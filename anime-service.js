const fs = require('fs');
const path = require('path');

const animeDataPath = path.join(__dirname, 'anime-data.json');

// Fayldan o'qish
function readFromFile() {
    try {
        const data = fs.readFileSync(animeDataPath, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return [];
    }
}

// Faylga yozish
function writeToFile(data) {
    try {
        fs.writeFileSync(animeDataPath, JSON.stringify(data, null, 2));
        return true;
    } catch (error) {
        console.error('Xatolik yuz berdi:', error);
        return false;
    }
}

// Barcha animelarni olish
function getAllAnime() {
    return readFromFile();
}

// Yangi anime qo'shish
function addAnime(anime) {
    const animeList = readFromFile();
    const newAnime = {
        id: Date.now().toString(),
        ...anime,
        createdAt: new Date().toISOString()
    };
    animeList.push(newAnime);
    return writeToFile(animeList) ? newAnime : null;
}

// Anime yangilash
function updateAnime(id, updatedData) {
    const animeList = readFromFile();
    const index = animeList.findIndex(a => a.id === id);
    if (index === -1) return false;
    
    animeList[index] = { ...animeList[index], ...updatedData };
    return writeToFile(animeList);
}

// Anime o'chirish
function deleteAnime(id) {
    const animeList = readFromFile();
    const filteredList = animeList.filter(a => a.id !== id);
    return writeToFile(filteredList);
}

module.exports = {
    getAllAnime,
    addAnime,
    updateAnime,
    deleteAnime
};
