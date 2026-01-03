// Anime Player Module
const AnimePlayer = (function() {
    // Private variables
    let animeList = [];
    let currentVideo = null;
    
    // DOM Elements
    const elements = {
        container: null,
        videoModal: null,
        videoPlayer: null,
        closeButton: null,
        videoContainer: null
    };

    // Initialize the module
    function init() {
        // Anime Player Module
const AnimePlayer = (function() {
    // Private variables
    let animeList = [];
    let currentVideo = null;
    
    // DOM Elements
    const elements = {
        container: null,
        videoModal: null,
        videoPlayer: null,
        closeButton: null,
        videoContainer: null
    };

    // Initialize the module
    function init() {
        cacheDom();
        bindEvents();
        loadAnimeData();
        
        // Initialize with empty array if no data exists
        if (!localStorage.getItem('animeData')) {
            localStorage.setItem('animeData', JSON.stringify([]));
        }
    }

    // Rest of the code remains the same...
    // [Previous cacheDom, bindEvents, loadAnimeData, etc. functions]
    
    // Public API
    return {
        init: init,
        refresh: loadAnimeData,
        getAnimeList: () => [...animeList]
    };
})();

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    if (typeof AnimePlayer !== 'undefined') {
        AnimePlayer.init();
    }
});
    }

    // Cache DOM elements
    function cacheDom() {
        elements.container = document.getElementById('animeContainer') || document.querySelector('.anime-list .container');
        elements.videoModal = document.createElement('div');
        elements.videoModal.id = 'videoModal';
        elements.videoModal.className = 'video-modal';
        elements.videoModal.innerHTML = `
            <div class="video-container">
                <span class="close-video">&times;</span>
                <video id="animeVideo" controls>
                    Your browser does not support the video tag.
                </video>
                <div class="video-controls">
                    <button class="skip-btn skip-back">-10s</button>
                    <button class="skip-btn skip-forward">+10s</button>
                </div>
            </div>
        `;
        document.body.appendChild(elements.videoModal);
        
        elements.videoPlayer = elements.videoModal.querySelector('#animeVideo');
        elements.closeButton = elements.videoModal.querySelector('.close-video');
        elements.videoContainer = elements.videoModal.querySelector('.video-container');
    }

    // Bind event listeners
    function bindEvents() {
        // Close video modal
        elements.closeButton.addEventListener('click', closeVideo);
        
        // Close modal when clicking outside
        elements.videoModal.addEventListener('click', (e) => {
            if (e.target === elements.videoModal) {
                closeVideo();
            }
        });

        // Listen for storage events to update the list when data changes
        window.addEventListener('storage', (e) => {
            if (e.key === 'animeData') {
                loadAnimeData();
            }
        });
        
        // Video controls
        const skipBack = elements.videoModal.querySelector('.skip-back');
        const skipForward = elements.videoModal.querySelector('.skip-forward');
        
        if (skipBack) skipBack.addEventListener('click', () => skipVideo(-10));
        if (skipForward) skipForward.addEventListener('click', () => skipVideo(10));
        
        // Click on video container for seeking
        elements.videoContainer.addEventListener('click', (e) => {
            if (e.target === elements.videoContainer) {
                const rect = elements.videoContainer.getBoundingClientRect();
                const clickX = e.clientX - rect.left;
                const width = rect.width;
                
                if (clickX > width / 2) {
                    skipVideo(10);
                } else {
                    skipVideo(-10);
                }
            }
        });
    }

    // Skip video by seconds
    function skipVideo(seconds) {
        if (!elements.videoPlayer) return;
        
        elements.videoPlayer.currentTime = Math.max(0, elements.videoPlayer.currentTime + seconds);
    }
    
    // Load anime data from localStorage
    function loadAnimeData() {
        try {
            const savedData = localStorage.getItem('animeData');
            if (savedData) {
                animeList = JSON.parse(savedData);
                renderAnimeList();
            } else {
                showMessage("Hozircha anime mavjud emas");
            }
        } catch (error) {
            console.error('Error loading anime data:', error);
            showMessage("Xatolik yuz berdi. Iltimos, qaytadan urinib ko'ring.", 'error');
        }
    }

    // Render anime list
    function renderAnimeList() {
        if (!elements.container) return;
        
        // Sort by creation date (newest first)
        const sortedAnime = [...animeList].sort((a, b) => 
            new Date(b.createdAt) - new Date(a.createdAt)
        );
        
        if (sortedAnime.length === 0) {
            elements.container.innerHTML = `
                <div class="no-anime">
                    <p>Hozircha anime mavjud emas. Iltimos, keyinroq yana keling.</p>
                </div>
            `;
            return;
        }
        
        elements.container.innerHTML = `
            <h2>Eng Yangi Animelar</h2>
            <p class="subtitle">Admin tomonidan qo'shilgan eng so'ngi animelar</p>
            <div class="anime-grid" id="animeGrid">
                ${sortedAnime.map(anime => `
                    <div class="anime-item" data-id="${anime.id}">
                        <div class="anime-poster" style="background-image: url('${anime.logo}');">
                            <div class="anime-overlay">
                                <button class="play-button">▶</button>
                            </div>
                        </div>
                        <div class="anime-details">
                            <h3 class="anime-title">${anime.title}</h3>
                            <p class="anime-description">${anime.description || 'Tavsif mavjud emas'}</p>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
        
        // Add event listeners to anime items
        document.querySelectorAll('.anime-item').forEach(item => {
            const playButton = item.querySelector('.play-button');
            const poster = item.querySelector('.anime-poster');
            
            const clickHandler = (e) => {
                e.stopPropagation();
                const animeId = parseInt(item.dataset.id);
                const anime = animeList.find(a => a.id === animeId);
                if (anime) {
                    playVideo(anime.video);
                }
            };
            
            if (playButton) playButton.addEventListener('click', clickHandler);
            if (poster) poster.addEventListener('click', clickHandler);
        });

        // Add click handlers to anime items
        document.querySelectorAll('.anime-logo').forEach(logo => {
            logo.addEventListener('click', handleAnimeClick);
        });
    }

    // Handle anime item click
    function handleAnimeClick(e) {
        const videoUrl = e.target.getAttribute('data-video');
        if (videoUrl) {
            playVideo(videoUrl);
        }
    }

    // Play video in modal
    function playVideo(videoUrl) {
        if (!elements.videoPlayer || !videoUrl) return;
        
        elements.videoPlayer.src = videoUrl;
        elements.videoModal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        
        // Store current video URL
        currentVideo = videoUrl;
        
        // Focus the video for keyboard controls
        elements.videoPlayer.focus();
        
        // Try to play the video
        const playPromise = elements.videoPlayer.play();
        
        // Handle autoplay restrictions
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                console.error('Video play failed:', error);
                elements.videoPlayer.controls = true;
            });
        }
    }

    // Close video player
    function closeVideo() {
        if (!elements.videoPlayer) return;
        
        elements.videoPlayer.pause();
        elements.videoPlayer.currentTime = 0;
        elements.videoModal.style.display = 'none';
        document.body.style.overflow = 'auto';
        currentVideo = null;
    }

    // Add new anime to the list
    function addAnime(animeData) {
        const newAnime = {
            id: Date.now(),
            title: animeData.title || 'Nomsiz Anime',
            description: animeData.description || '',
            logo: animeData.logo || 'https://via.placeholder.com/300x400?text=Anime+Logo',
            video: animeData.video || '',
            createdAt: new Date().toISOString()
        };
        
        // Add to the beginning of the list
        animeList.unshift(newAnime);
        saveAnimeData();
        renderAnimeList();
        return newAnime;
    }
    
    // Save anime data to localStorage
    function saveAnimeData() {
        localStorage.setItem('animeData', JSON.stringify(animeList));
    }
    
    // Show message in container
    function showMessage(message, type = 'info') {
        elements.container.innerHTML = `
            <div class="anime-message ${type}">
                ${message}
            </div>
        `;
    }

    // Public API
    return {
        init: init,
        refresh: loadAnimeData,
        addAnime: addAnime,
        getAnimeList: () => [...animeList]
    };
})();

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    AnimePlayer.init();
});
