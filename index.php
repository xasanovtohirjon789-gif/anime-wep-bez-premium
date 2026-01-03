<?php
require_once 'config/db.php';

// Fetch all anime from database
$sql = "SELECT * FROM anime ORDER BY id DESC";
$result = $conn->query($sql);
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Anime Website</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <style>
        .anime-card {
            transition: transform 0.3s;
            margin-bottom: 20px;
        }
        .anime-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 4px 15px rgba(0,0,0,0.1);
        }
        .anime-cover {
            height: 300px;
            object-fit: cover;
        }
        .navbar-brand {
            font-weight: bold;
            font-size: 1.5rem;
        }
        .status-badge {
            position: absolute;
            top: 10px;
            right: 10px;
        }
    </style>
</head>
<body>
    <!-- Navigation -->
    <nav class="navbar navbar-expand-lg navbar-dark bg-dark">
        <div class="container">
            <a class="navbar-brand" href="index.php">AnimeHub</a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
                <span class="navbar-toggler-icon"></span>
            </button>
            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav me-auto">
                    <li class="nav-item">
                        <a class="nav-link active" href="index.php">Home</a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link" href="#popular">Popular</a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link" href="#genres">Genres</a>
                    </li>
                </ul>
                <div class="d-flex">
                    <a href="admin/login.php" class="btn btn-outline-light me-2">Admin Login</a>
                    <a href="#" class="btn btn-primary">Sign In</a>
                </div>
            </div>
        </div>
    </nav>

    <!-- Hero Section -->
    <div class="bg-dark text-white py-5">
        <div class="container text-center py-5">
            <h1 class="display-4 fw-bold">Welcome to AnimeHub</h1>
            <p class="lead">Watch your favorite anime shows and discover new ones</p>
            <div class="input-group mb-3 mx-auto" style="max-width: 600px;">
                <input type="text" class="form-control form-control-lg" placeholder="Search for anime...">
                <button class="btn btn-primary" type="button">Search</button>
            </div>
        </div>
    </div>

    <!-- Latest Anime -->
    <div class="container my-5">
        <h2 class="mb-4">Latest Additions</h2>
        <div class="row">
            <?php
            if ($result->num_rows > 0) {
                while($row = $result->fetch_assoc()) {
                    echo '<div class="col-md-3 mb-4">';
                    echo '  <div class="card anime-card h-100">';
                    echo '    <div class="position-relative">';
                    echo '      <img src="' . $row['image_path'] . '" class="card-img-top anime-cover" alt="' . $row['title'] . '">';
                    echo '      <span class="badge bg-' . ($row['status'] == 'ongoing' ? 'warning' : 'success') . ' status-badge">' . ucfirst($row['status']) . '</span>';
                    echo '    </div>';
                    echo '    <div class="card-body">';
                    echo '      <h5 class="card-title">' . $row['title'] . '</h5>';
                    echo '      <p class="card-text text-muted">' . substr($row['description'], 0, 100) . '...</p>';
                    echo '      <div class="d-flex justify-content-between align-items-center">';
                    echo '        <small class="text-muted">' . $row['episodes'] . ' Episodes</small>';
                    echo '        <a href="anime.php?id=' . $row['id'] . '" class="btn btn-sm btn-outline-primary">Watch Now</a>';
                    echo '      </div>';
                    echo '    </div>';
                    echo '  </div>';
                    echo '</div>';
                }
            } else {
                echo '<div class="col-12 text-center py-5">';
                echo '  <h3>No anime found</h3>';
                echo '  <p class="text-muted">Check back later for updates</p>';
                echo '</div>';
            }
            ?>
        </div>
    </div>

    <!-- Footer -->
    <footer class="bg-dark text-white py-4 mt-5">
        <div class="container">
            <div class="row">
                <div class="col-md-4">
                    <h5>About AnimeHub</h5>
                    <p>Your ultimate destination for watching anime online. Stream your favorite shows in HD quality.</p>
                </div>
                <div class="col-md-4">
                    <h5>Quick Links</h5>
                    <ul class="list-unstyled">
                        <li><a href="#" class="text-white">Home</a></li>
                        <li><a href="#" class="text-white">Popular Anime</a></li>
                        <li><a href="#" class="text-white">Genres</a></li>
                        <li><a href="#" class="text-white">Contact Us</a></li>
                    </ul>
                </div>
                <div class="col-md-4">
                    <h5>Connect With Us</h5>
                    <div class="social-links">
                        <a href="#" class="text-white me-2"><i class="fab fa-facebook-f"></i></a>
                        <a href="#" class="text-white me-2"><i class="fab fa-twitter"></i></a>
                        <a href="#" class="text-white me-2"><i class="fab fa-instagram"></i></a>
                        <a href="#" class="text-white"><i class="fab fa-discord"></i></a>
                    </div>
                </div>
            </div>
            <hr>
            <div class="text-center">
                <p class="mb-0">&copy; <?php echo date('Y'); ?> AnimeHub. All rights reserved.</p>
            </div>
        </div>
    </footer>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>
