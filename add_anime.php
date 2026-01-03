<?php
session_start();
require_once '../config/db.php';

// Check if user is logged in
if (!isset($_SESSION['admin_id'])) {
    header("Location: login.php");
    exit();
}

$error = '';
$success = '';

// Check if form is submitted
if ($_SERVER["REQUEST_METHOD"] == "POST") {
    // Validate and sanitize input
    $title = trim($_POST['title'] ?? '');
    $description = trim($_POST['description'] ?? '');
    $episodes = (int)($_POST['episodes'] ?? 0);
    $status = in_array($_POST['status'] ?? '', ['ongoing', 'completed', 'upcoming']) 
        ? $_POST['status'] 
        : 'ongoing';
    
    // Validate required fields
    if (empty($title) || empty($description) || $episodes <= 0) {
        $error = 'Please fill in all required fields.';
    } 
    // Check if image was uploaded
    else if (!isset($_FILES['image']) || $_FILES['image']['error'] === UPLOAD_ERR_NO_FILE) {
        $error = 'Please select an image file.';
    } 
    else {
        // Handle file upload
        $upload_dir = "../assets/images/anime/";
        
        // Create directory if it doesn't exist
        if (!file_exists($upload_dir)) {
            if (!mkdir($upload_dir, 0777, true)) {
                $error = 'Failed to create upload directory.';
            }
        }
        
        if (empty($error)) {
            $file_name = uniqid() . '_' . basename($_FILES["image"]["name"]);
            $target_file = $upload_dir . $file_name;
            $imageFileType = strtolower(pathinfo($target_file, PATHINFO_EXTENSION));
            
            // Check if file is an actual image
            $check = getimagesize($_FILES["image"]["tmp_name"]);
            if ($check === false) {
                $error = 'File is not an image.';
            }
            // Check file size (5MB max)
            else if ($_FILES["image"]["size"] > 5000000) {
                $error = 'Sorry, your file is too large. Max size is 5MB.';
            }
            // Allow certain file formats
            else if (!in_array($imageFileType, ['jpg', 'jpeg', 'png', 'gif'])) {
                $error = 'Sorry, only JPG, JPEG, PNG & GIF files are allowed.';
            }
            
            // If no errors, process the upload and database insert
            if (empty($error)) {
                // Use prepared statement to prevent SQL injection
                $sql = "INSERT INTO anime (title, description, episodes, status, image_path) 
                        VALUES (?, ?, ?, ?, ?)";
                
                $image_path = "assets/images/anime/" . $file_name;
                $stmt = $conn->prepare($sql);
                $stmt->bind_param("ssiss", $title, $description, $episodes, $status, $image_path);
                
                if ($stmt->execute()) {
                    // Move uploaded file after successful database insert
                    if (move_uploaded_file($_FILES["image"]["tmp_name"], $target_file)) {
                        $success = 'Anime added successfully!';
                        // Clear form
                        $title = $description = '';
                        $episodes = 0;
                        $status = 'ongoing';
                    } else {
                        // If file move fails, delete the database record
                        $conn->query("DELETE FROM anime WHERE image_path = '" . $conn->real_escape_string($image_path) . "'");
                        $error = 'Error uploading file. Please try again.';
                    }
                } else {
                    $error = 'Error saving to database: ' . $conn->error;
                }
                $stmt->close();
            }
        }
    }
}
?>

<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Add New Anime - Admin Panel</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.0.0/css/all.min.css">
    <style>
        body {
            background-color: #f8f9fa;
        }
        .form-container {
            background: white;
            border-radius: 10px;
            box-shadow: 0 0 20px rgba(0,0,0,0.1);
            padding: 30px;
            margin-top: 30px;
            margin-bottom: 30px;
        }
        .preview-image {
            max-width: 200px;
            max-height: 200px;
            margin-top: 15px;
            display: none;
            border-radius: 5px;
            border: 1px solid #ddd;
        }
    </style>
</head>
<body>
    <nav class="navbar navbar-expand-lg navbar-dark bg-dark">
        <div class="container">
            <a class="navbar-brand" href="index.php">AnimeHub Admin</a>
            <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
                <span class="navbar-toggler-icon"></span>
            </button>
            <div class="collapse navbar-collapse" id="navbarNav">
                <ul class="navbar-nav me-auto">
                    <li class="nav-item">
                        <a class="nav-link" href="index.php">Dashboard</a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link active" href="add_anime.php">Add Anime</a>
                    </li>
                </ul>
                <div class="d-flex">
                    <a href="logout.php" class="btn btn-outline-light">Logout</a>
                </div>
            </div>
        </div>
    </nav>

    <div class="container">
        <div class="row justify-content-center">
            <div class="col-lg-8">
                <div class="form-container">
                    <h2 class="mb-4">
                        <i class="fas fa-plus-circle me-2"></i>Add New Anime
                    </h2>
                    
                    <?php if (!empty($error)): ?>
                        <div class="alert alert-danger alert-dismissible fade show" role="alert">
                            <i class="fas fa-exclamation-circle me-2"></i><?php echo htmlspecialchars($error); ?>
                            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
                        </div>
                    <?php endif; ?>
                    
                    <?php if (!empty($success)): ?>
                        <div class="alert alert-success alert-dismissible fade show" role="alert">
                            <i class="fas fa-check-circle me-2"></i><?php echo htmlspecialchars($success); ?>
                            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
                        </div>
                    <?php endif; ?>
                    
                    <form action="add_anime.php" method="post" enctype="multipart/form-data" class="mt-4">
                        <div class="mb-3">
                            <label for="title" class="form-label">Anime Title <span class="text-danger">*</span></label>
                            <input type="text" class="form-control" id="title" name="title" required 
                                   value="<?php echo isset($title) ? htmlspecialchars($title) : ''; ?>">
                        </div>
                        
                        <div class="mb-3">
                            <label for="description" class="form-label">Description <span class="text-danger">*</span></label>
                            <textarea class="form-control" id="description" name="description" rows="5" required><?php 
                                echo isset($description) ? htmlspecialchars($description) : ''; 
                            ?></textarea>
                        </div>
                        
                        <div class="row">
                            <div class="col-md-6 mb-3">
                                <label for="episodes" class="form-label">Number of Episodes <span class="text-danger">*</span></label>
                                <input type="number" class="form-control" id="episodes" name="episodes" required min="1"
                                       value="<?php echo isset($episodes) ? (int)$episodes : ''; ?>">
                            </div>
                            
                            <div class="col-md-6 mb-3">
                                <label for="status" class="form-label">Status <span class="text-danger">*</span></label>
                                <select class="form-select" id="status" name="status" required>
                                    <option value="ongoing" <?php echo (isset($status) && $status === 'ongoing') ? 'selected' : ''; ?>>Ongoing</option>
                                    <option value="completed" <?php echo (isset($status) && $status === 'completed') ? 'selected' : ''; ?>>Completed</option>
                                    <option value="upcoming" <?php echo (isset($status) && $status === 'upcoming') ? 'selected' : ''; ?>>Upcoming</option>
                                </select>
                            </div>
                        </div>
                        
                        <div class="mb-4">
                            <label for="image" class="form-label">Cover Image <span class="text-danger">*</span></label>
                            <input class="form-control" type="file" id="image" name="image" accept="image/*" required>
                            <div class="form-text">Max file size: 5MB. Allowed formats: JPG, JPEG, PNG, GIF</div>
                            <img id="imagePreview" src="#" alt="Preview" class="preview-image">
                        </div>
                        
                        <div class="d-flex justify-content-between align-items-center">
                            <a href="index.php" class="btn btn-outline-secondary">
                                <i class="fas fa-arrow-left me-1"></i> Back to Dashboard
                            </a>
                            <button type="submit" class="btn btn-primary">
                                <i class="fas fa-plus-circle me-1"></i> Add Anime
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    </div>

    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.1.3/dist/js/bootstrap.bundle.min.js"></script>
    <script>
        // Image preview functionality
        document.getElementById('image').addEventListener('change', function(e) {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                const preview = document.getElementById('imagePreview');
                
                reader.onload = function(e) {
                    preview.src = e.target.result;
                    preview.style.display = 'block';
                }
                
                reader.readAsDataURL(file);
            }
        });
        
        // Auto-hide alerts after 5 seconds
        window.setTimeout(function() {
            const alerts = document.querySelectorAll('.alert');
            alerts.forEach(alert => {
                const bsAlert = new bootstrap.Alert(alert);
                bsAlert.close();
            });
        }, 5000);
    </script>
</body>
</html>
