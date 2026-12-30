const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');
const multer = require('multer');
const fs = require('fs');

// Largest file that can be uploaded, in MB
const MAX_UPLOAD_MB = 100;

// Uploads are kept outside 'public' so they are never served as web pages
const uploadsDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

// Older versions stored uploads in public/uploads, so move any files left there
function migrateOldUploads() {
    const oldDir = path.join(__dirname, 'public', 'uploads');
    if (!fs.existsSync(oldDir)) {
        return;
    }

    for (const entry of fs.readdirSync(oldDir, { withFileTypes: true })) {
        const from = path.join(oldDir, entry.name);
        const to = path.join(uploadsDir, entry.name);
        try {
            if (!entry.isFile() || fs.existsSync(to)) {
                throw new Error('not a regular file, or the name is already in uploads');
            }
            // Copy then delete, as a rename fails if the folders are on different disks
            fs.copyFileSync(from, to, fs.constants.COPYFILE_EXCL);
            const { atime, mtime } = fs.statSync(from);
            fs.utimesSync(to, atime, mtime);
            fs.unlinkSync(from);
            console.log(`Moved ${entry.name} from public/uploads to uploads`);
        } catch (error) {
            console.error(`Could not move ${from}, please move or delete it by hand:`, error.message);
        }
    }

    // Remove the old folder once it is empty
    if (fs.readdirSync(oldDir).length === 0) {
        try {
            fs.rmdirSync(oldDir);
        } catch (error) {
            console.error(`Could not remove ${oldDir}:`, error.message);
        }
    }
}
migrateOldUploads();

// Turn a name sent by a client into a path, or null if it isn't a file directly inside uploads
function getUploadPath(name) {
    if (typeof name !== 'string' || name !== path.basename(name)) {
        return null;
    }

    const filePath = path.resolve(uploadsDir, name);
    if (path.dirname(filePath) !== uploadsDir || !fs.existsSync(filePath)) {
        return null;
    }
    return filePath;
}

// Configure multer storage
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + '-' + file.originalname);
    }
});
const upload = multer({
    storage: storage,
    limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 }
});

// Create Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Serve static files from the 'public' directory
app.use(express.static(path.join(__dirname, 'public')));

// Store the current text
let currentText = '';

// Store information about uploaded files
let uploadedFiles = [];

// Function to get the list of files from the uploads directory
function getUploadedFiles() {
    try {
        if (!fs.existsSync(uploadsDir)) {
            return [];
        }

        const files = fs.readdirSync(uploadsDir);
        return files.map(file => {
            const stats = fs.statSync(path.join(uploadsDir, file));
            return {
                name: file,
                originalName: file.substring(file.indexOf('-') + 1),
                size: stats.size,
                date: stats.mtime
            };
        });
    } catch (error) {
        console.error('Error reading uploads directory:', error);
        return [];
    }
}

// Initialise uploaded files list
uploadedFiles = getUploadedFiles();

// File upload route
app.post('/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).send('No file uploaded');
    }

    const fileInfo = {
        name: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        date: new Date()
    };

    uploadedFiles.push(fileInfo);

    // Notify all clients about the new file
    io.emit('fileUploaded', fileInfo);
    io.emit('fileList', uploadedFiles);

    res.status(200).send(fileInfo);
}, (error, req, res, next) => {
    if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).send(`file is too large (the limit is ${MAX_UPLOAD_MB} MB)`);
    }

    console.error('Error uploading file:', error);
    res.status(error instanceof multer.MulterError ? 400 : 500).send('upload failed');
});

// File download route
app.get('/download/:filename', (req, res) => {
    const filename = req.params.filename;

    if (!getUploadPath(filename)) {
        return res.status(404).send('File not found');
    }

    // Get the original file name from the stored filename
    const originalName = filename.substring(filename.indexOf('-') + 1);

    // Always send as a download, never as something the browser will display or run
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(filename, originalName, { root: uploadsDir });
});

// Socket.IO connection handling
io.on('connection', (socket) => {
    console.log('A user connected');

    // When a client requests the current text
    socket.on('getText', () => {
        socket.emit('text', currentText);
    });

    // Send the list of files to the new client
    socket.emit('fileList', uploadedFiles);

    // When a client updates the text
    socket.on('updateText', (text) => {
        currentText = text;
        // Broadcast the updated text to all clients except the sender
        socket.broadcast.emit('text', text);
    });

    // When a client requests the file list
    socket.on('getFileList', () => {
        socket.emit('fileList', uploadedFiles);
    });

    // When a client disconnects
    socket.on('disconnect', () => {
        console.log('A user disconnected');
    });

    // When a client requests to delete a file
    socket.on('deleteFile', (fileName) => {
        const filePath = getUploadPath(fileName);
        if (!filePath) {
            return;
        }

        try {
            fs.unlinkSync(filePath);
        } catch (error) {
            console.error('Error deleting file:', error);
            return;
        }
        uploadedFiles = uploadedFiles.filter(file => file.name !== fileName);
        io.emit('fileList', uploadedFiles);
    });
});

// Start the server
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
    console.log('To access from other devices on the same network, use your local IP address');
});
