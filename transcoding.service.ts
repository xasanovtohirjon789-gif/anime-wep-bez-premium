import { Injectable, BadRequestException } from '@nestjs/common';
import { TranscodingJob, TranscodeRequest } from './types';
import { DbUtil, Logger } from '../backend/shared/utils';
import * as postgres from 'pg';
import * as redis from 'redis';
import * as ffmpeg from 'fluent-ffmpeg';
import * as path from 'path';
import * as fs from 'fs/promises';
import * as aws from 'aws-sdk';

@Injectable()
export class TranscodingService {
  private pool: postgres.Pool;
  private redisClient: redis.RedisClient;
  private s3Client: aws.S3;
  private jobQueue: string = 'transcode_queue';

  constructor() {
    this.pool = new postgres.Pool({
      connectionString: process.env.DATABASE_URL
    });

    this.redisClient = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });

    this.s3Client = new aws.S3({
      endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
      s3ForcePathStyle: true
    });

    this.redisClient.on('error', (err) => Logger.error('Redis error', err));
    this.startWorker();
  }

  async submitTranscodingJob(request: TranscodeRequest): Promise<TranscodingJob> {
    const jobId = DbUtil.generateId('job_');

    try {
      const result = await this.pool.query(
        `INSERT INTO transcoding_jobs (id, episode_id, input_file_path, status, quality_profiles, progress_percentage, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          jobId,
          request.episode_id,
          request.input_file_path,
          'pending',
          JSON.stringify(request.quality_profiles),
          0,
          new Date()
        ]
      );

      const job = this.mapTranscodingJob(result.rows[0]);

      // Add job to queue
      await this.redisClient.lPush(this.jobQueue, JSON.stringify(job));

      Logger.info(`Transcoding job submitted: ${jobId} for episode ${request.episode_id}`);
      return job;
    } catch (error) {
      Logger.error('Transcoding job submission error', error);
      throw new BadRequestException('Failed to submit transcoding job');
    }
  }

  async getJobStatus(jobId: string): Promise<TranscodingJob | null> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM transcoding_jobs WHERE id = $1',
        [jobId]
      );

      return result.rows[0] ? this.mapTranscodingJob(result.rows[0]) : null;
    } catch (error) {
      Logger.error(`Error getting job status ${jobId}`, error);
      return null;
    }
  }

  async cancelJob(jobId: string): Promise<boolean> {
    try {
      await this.pool.query(
        `UPDATE transcoding_jobs SET status = $1, updated_at = $2 WHERE id = $3`,
        ['cancelled', new Date(), jobId]
      );

      Logger.info(`Transcoding job cancelled: ${jobId}`);
      return true;
    } catch (error) {
      Logger.error(`Error cancelling job ${jobId}`, error);
      return false;
    }
  }

  async retryJob(jobId: string): Promise<TranscodingJob | null> {
    try {
      const result = await this.pool.query(
        `UPDATE transcoding_jobs SET status = $1, error_message = NULL, progress_percentage = 0, updated_at = $2 WHERE id = $3 RETURNING *`,
        ['pending', new Date(), jobId]
      );

      if (result.rows[0]) {
        const job = this.mapTranscodingJob(result.rows[0]);
        await this.redisClient.lPush(this.jobQueue, JSON.stringify(job));
        Logger.info(`Transcoding job retried: ${jobId}`);
        return job;
      }

      return null;
    } catch (error) {
      Logger.error(`Error retrying job ${jobId}`, error);
      return null;
    }
  }

  async getJobsByEpisode(episodeId: string): Promise<TranscodingJob[]> {
    try {
      const result = await this.pool.query(
        'SELECT * FROM transcoding_jobs WHERE episode_id = $1 ORDER BY created_at DESC',
        [episodeId]
      );

      return result.rows.map(row => this.mapTranscodingJob(row));
    } catch (error) {
      Logger.error(`Error getting jobs for episode ${episodeId}`, error);
      return [];
    }
  }

  async getQueueStats(): Promise<Record<string, any>> {
    try {
      const queueLength = await this.redisClient.lLen(this.jobQueue);
      const processingResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM transcoding_jobs WHERE status = $1',
        ['processing']
      );
      const completedResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM transcoding_jobs WHERE status = $1',
        ['completed']
      );
      const failedResult = await this.pool.query(
        'SELECT COUNT(*) as count FROM transcoding_jobs WHERE status = $1',
        ['failed']
      );

      return {
        queue_length: queueLength,
        processing: parseInt(processingResult.rows[0].count, 10),
        completed: parseInt(completedResult.rows[0].count, 10),
        failed: parseInt(failedResult.rows[0].count, 10)
      };
    } catch (error) {
      Logger.error('Error getting queue stats', error);
      return {};
    }
  }

  private async startWorker() {
    setInterval(async () => {
      await this.processNextJob();
    }, 5000);
  }

  private async processNextJob() {
    try {
      const jobData = await this.redisClient.rPop(this.jobQueue);
      if (!jobData) return;

      const job = JSON.parse(jobData);

      await this.pool.query(
        `UPDATE transcoding_jobs SET status = $1, updated_at = $2 WHERE id = $3`,
        ['processing', new Date(), job.id]
      );

      await this.transcodeVideo(job);
    } catch (error) {
      Logger.error('Worker error', error);
    }
  }

  private async transcodeVideo(job: TranscodingJob) {
    try {
      const inputFile = job.input_file_path;
      const outputBasePath = `/transcode/${job.episode_id}`;

      // Create output directory
      await fs.mkdir(outputBasePath, { recursive: true });

      // Transcode for each quality
      for (const profile of job.quality_profiles || []) {
        const outputFile = path.join(outputBasePath, `${profile.resolution}.mp4`);

        await new Promise<void>((resolve, reject) => {
          ffmpeg(inputFile)
            .outputOptions([
              `-vf scale=${this.getResolutionWidth(profile.resolution)}:-1`,
              `-b:v ${profile.bitrate}`,
              `-r ${profile.fps}`
            ])
            .output(outputFile)
            .on('progress', async (progress) => {
              const percentage = Math.round(progress.percent || 0);
              await this.updateJobProgress(job.id, percentage);
            })
            .on('end', async () => {
              Logger.info(`Transcoded ${profile.resolution} for episode ${job.episode_id}`);
              resolve();
            })
            .on('error', (err) => {
              Logger.error(`Transcoding error for ${profile.resolution}:`, err);
              reject(err);
            })
            .run();
        });
      }

      // Generate HLS manifest
      const hlsManifestPath = await this.generateHLSManifest(job.episode_id, outputBasePath);

      // Upload to S3
      await this.uploadToS3(outputBasePath, job.episode_id);

      // Update job status
      await this.pool.query(
        `UPDATE transcoding_jobs SET status = $1, completed_at = $2, updated_at = $3 WHERE id = $4`,
        ['completed', new Date(), new Date(), job.id]
      );

      // Update episode with manifest path
      await this.updateEpisodeManifest(job.episode_id, hlsManifestPath);

      Logger.info(`Transcoding completed for job ${job.id}`);
    } catch (error) {
      Logger.error(`Transcoding failed for job ${job.id}`, error);

      await this.pool.query(
        `UPDATE transcoding_jobs SET status = $1, error_message = $2, updated_at = $3 WHERE id = $4`,
        ['failed', error instanceof Error ? error.message : 'Unknown error', new Date(), job.id]
      );
    }
  }

  private async generateHLSManifest(episodeId: string, basePath: string): Promise<string> {
    const manifestPath = path.join(basePath, 'index.m3u8');
    const content = `#EXTM3U
#EXT-X-VERSION:3
#EXT-X-TARGETDURATION:10
#EXT-X-MEDIA-SEQUENCE:0
#EXTINF:10.0,
360p.mp4
#EXT-X-ENDLIST
`;

    await fs.writeFile(manifestPath, content);
    return manifestPath;
  }

  private async uploadToS3(basePath: string, episodeId: string) {
    const files = await fs.readdir(basePath);

    for (const file of files) {
      const filePath = path.join(basePath, file);
      const fileBuffer = await fs.readFile(filePath);
      const s3Key = `episodes/${episodeId}/${file}`;

      await this.s3Client.putObject({
        Bucket: process.env.S3_BUCKET || 'anime',
        Key: s3Key,
        Body: fileBuffer,
        ContentType: 'video/mp4'
      }).promise();

      Logger.info(`Uploaded ${s3Key} to S3`);
    }
  }

  private async updateJobProgress(jobId: string, percentage: number) {
    try {
      await this.pool.query(
        'UPDATE transcoding_jobs SET progress_percentage = $1 WHERE id = $2',
        [Math.min(percentage, 100), jobId]
      );
    } catch (error) {
      Logger.error(`Error updating job progress ${jobId}`, error);
    }
  }

  private async updateEpisodeManifest(episodeId: string, manifestPath: string) {
    try {
      const s3Url = `${process.env.S3_ENDPOINT}/${process.env.S3_BUCKET || 'anime'}/episodes/${episodeId}/index.m3u8`;

      await this.pool.query(
        'UPDATE episodes SET hls_manifest_path = $1, status = $2 WHERE id = $3',
        [s3Url, 'published', episodeId]
      );

      Logger.info(`Episode ${episodeId} manifest updated`);
    } catch (error) {
      Logger.error(`Error updating episode manifest ${episodeId}`, error);
    }
  }

  private getResolutionWidth(resolution: string): number {
    const resolutions: Record<string, number> = {
      '360p': 640,
      '480p': 854,
      '720p': 1280,
      '1080p': 1920,
      '2160p': 3840
    };
    return resolutions[resolution] || 1280;
  }

  private mapTranscodingJob(row: any): TranscodingJob {
    return {
      id: row.id,
      episode_id: row.episode_id,
      input_file_path: row.input_file_path,
      status: row.status,
      quality_profiles: JSON.parse(row.quality_profiles || '[]'),
      progress_percentage: row.progress_percentage,
      error_message: row.error_message,
      created_at: row.created_at,
      completed_at: row.completed_at
    };
  }
}
