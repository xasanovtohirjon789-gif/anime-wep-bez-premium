const express = require('express');
const animeService = require('./anime-service');
const fs = require('fs');
const path = require('path');
const app = express();
const port = 3000;

app.use(express.json());
app.use(express.static('public'));

// Public papkasini va index.html faylini yaratish
function ensurePublicDir() {
    const publicDir = path.join(__dirname, 'public');
    if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir);
    }

    const indexPath = path.join(publicDir, 'index.html');
    const indexHtml = `<!DOCTYPE html>
    <html lang="uz">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Anime Platformasi</title>
        <style>
            body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
            .anime-list { margin-top: 20px; }
            .anime-card { 
                border: 1px solid #ddd; 
                padding: 15px; 
                margin-bottom: 10px; 
                border-radius: 5px;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .anime-info { flex: 1; }
            .anime-actions { margin-left: 15px; }
            .add-form { 
                background: #f5f5f5; 
                padding: 20px; 
                border-radius: 5px; 
                margin: 20px 0; 
            }
            input, textarea, button { 
                display: block; 
                margin-bottom: 10px; 
                width: 100%; 
                padding: 8px; 
                box-sizing: border-box;
            }
            button { 
                background: #4CAF50; 
                color: white; 
                border: none; 
                padding: 10px; 
                cursor: pointer; 
                border-radius: 4px;
            }
            button.delete { background: #f44336; }
            button:hover { opacity: 0.9; }
            h1 { color: #333; }
            .success { color: #4CAF50; margin: 10px 0; }
            .error { color: #f44336; margin: 10px 0; }
        </style>
    </head>
    <body>
        <h1>Anime Platformasi</h1>
        
        <div class="add-form">
            <h2>Yangi Anime Qo'shish</h2>
            <input type="text" id="title" placeholder="Anime nomi" required>
            <textarea id="description" placeholder="Tavsif" rows="3" required></textarea>
            <input type="text" id="imageUrl" placeholder="Rasm manzili" required>
            <input type="text" id="videoUrl" placeholder="Video manzili" required>
            <button onclick="addAnime()">Qo'shish</button>
            <div id="message"></div>
        </div>

        <div class="anime-list" id="animeList">
            <p>Animelar yuklanmoqda...</p>
        </div>

        <script>
            // Xabarlarni ko'rsatish
            function showMessage(message, isError = false) {
                const msgDiv = document.getElementById('message');
                msgDiv.textContent = message;
                msgDiv.className = isError ? 'error' : 'success';
                setTimeout(() => msgDiv.textContent = '', 3000);
            }

            // Animelarni yuklash
            async function loadAnime() {
                try {
                    const response = await fetch('/api/anime');
                    const animeList = await response.json();
                    const container = document.getElementById('animeList');
                    
                    if (animeList.length === 0) {
                        container.innerHTML = '<p>Hozircha animelar mavjud emas</p>';
                        return;
                    }
                    
                    container.innerHTML = '';
                    animeList.forEach(anime => {
                        const div = document.createElement('div');
                        div.className = 'anime-card';
                        div.innerHTML = \`
                            <div class="anime-info">
                                <h3>\${anime.title}</h3>
                                <p>\${anime.description}</p>
                                <small>Qo'shilgan: \${new Date(anime.createdAt).toLocaleString()}</small>
                            </div>
                            <div class="anime-actions">
                                <button class="delete" onclick="deleteAnime('\${anime.id}')">O'chirish</button>
                            </div>
                        \`;
                        container.appendChild(div);
                    });
                } catch (error) {
                    console.error('Xatolik yuz berdi:', error);
                    showMessage('Animelarni yuklashda xatolik yuz berdi', true);
                }
            }

            // Yangi anime qo'shish
            async function addAnime() {
                const title = document.getElementById('title').value.trim();
                const description = document.getElementById('description').value.trim();
                const imageUrl = document.getElementById('imageUrl').value.trim();
                const videoUrl = document.getElementById('videoUrl').value.trim();

                if (!title || !description || !imageUrl || !videoUrl) {
                    showMessage('Iltimos, barcha maydonlarni to\\'ldiring', true);
                    return;
                }

                try {
                    const response = await fetch('/api/anime', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            title,
                            description,
                            imageUrl,
                            videoUrl
                        })
                    });

                    if (response.ok) {
                        // Maydonlarni tozalash
                        document.getElementById('title').value = '';
                        document.getElementById('description').value = '';
                        document.getElementById('imageUrl').value = '';
                        document.getElementById('videoUrl').value = '';

                        showMessage('Anime muvaffaqiyatli qo\\'shildi!');
                        loadAnime();
                    } else {
                        const error = await response.json();
                        throw new Error(error.error || 'Xatolik yuz berdi');
                    }
                } catch (error) {
                    console.error('Xatolik yuz berdi:', error);
                    showMessage(error.message || 'Anime qo\\'shib bo\\'lmadi', true);
                }
            }

            // Anime o'chirish
            async function deleteAnime(id) {
                if (!confirm('Rostan ham o\\'chirmoqchimisiz?')) return;

                try {
                    const response = await fetch(\`/api/anime/\${id}\`, { 
                        method: 'DELETE' 
                    });

                    if (response.ok) {
                        showMessage('Anime muvaffaqiyatli o\\'chirildi');
                        loadAnime();
                    } else {
                        const error = await response.json();
                        throw new Error(error.error || 'Xatolik yuz berdi');
                    }
                } catch (error) {
                    console.error('Xatolik yuz berdi:', error);
                    showMessage(error.message || 'Anime o\\'chirib bo\\'lmadi', true);
                }
            }

            // Dastur yuklanganda animelarni yuklash
            document.addEventListener('DOMContentLoaded', loadAnime);
        </script>
    </body>
    </html>`;

    fs.writeFileSync(indexPath, indexHtml);
}

// Public papkasini yaratish
ensurePublicDir();

// API endpoints
app.get('/api/anime', (req, res) => {
    res.json(animeService.getAllAnime());
});

app.post('/api/anime', (req, res) => {
    const newAnime = animeService.addAnime(req.body);
    if (newAnime) {
        res.status(201).json(newAnime);
    } else {
        res.status(500).json({ error: 'Anime qo\\'shib bo\\'lmadi' });
    }
});

app.put('/api/anime/:id', (req, res) => {
    const success = animeService.updateAnime(req.params.id, req.body);
    if (success) {
        res.json({ success: true });
    } else {
        res.status(404).json({ error: 'Anime topilmadi' });
    }
});

app.delete('/api/anime/:id', (req, res) => {
    const success = animeService.deleteAnime(req.params.id);
    if (success) {
        res.json({ success: true });
    } else {
        res.status(404).json({ error: 'Anime topilmadi' });
    }
});

app.listen(port, () => {
    console.log(`Server http://localhost:${port} da ishlamoqda`);
});