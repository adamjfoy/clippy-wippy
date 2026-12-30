# clippy-wippy
A simple browser-based app that allows you to share text and files across different devices on the same network. 

Basically a cross-device clipboard (clippy-wippy). 

## features
- Multi-line text box for typing or pasting text.
- Real-time text synchronisation across all connected devices.
- File upload and download functionality (filey-wiley).
- Simple and responsive user interface.
- Works on any device with a web browser.

## requirements
- Node.js 
- npm 

## installation
1. Clone this repository or download the source code
2. Navigate to the project directory
3. Install dependencies:

```bash
npm install
```

## running the app
Start the server:

```bash
npm start
```

The application will be available at:
- `http://localhost:3000` (on the host machine)
- `http://<your-local-ip>:3000` (for other devices on the same network)

To find your local IP address:
- On Windows: Open Command Prompt and type `ipconfig`
- On macOS/Linux: Open Terminal and type `ifconfig` or `ip addr`

## updating from an older version
Older versions kept uploads in `public/uploads`, where anyone could open them as web pages. They now live in `uploads`. Any files in the old folder are moved across the first time the new version starts, and a message is logged for anything that can't be moved.

After updating the code, run `npm install` again and restart the app.

## security
There are no accounts or passwords: anyone who can reach the app can read the text and download or delete files. Only run it on a network you trust, and don't expose it to the internet.

## how it works
### text sharing
1. The server maintains the current state of the text.
2. When a user connects, they receive the current text under "clippy wippy".
3. When any user updates the text, the changes are broadcast to all other connected users.
4. All connected users see the same text in real-time.

### file sharing
1. Files are uploaded through the "filey wiley" section.
2. Uploaded files are stored on the server in the `uploads` folder, up to 100 MB each. To change the limit, edit `MAX_UPLOAD_MB` at the top of `index.js`.
3. When a file is uploaded, all connected clients are notified.
4. All users can see, download and delete the uploaded files. Files are always sent as downloads, so an uploaded web page won't open in the browser.
5. Files are listed with their original name, size, and upload date.

## technologies used
- Express.js - Web server framework.
- Socket.IO - Real-time bidirectional event-based communication.
- HTML/CSS/JavaScript - Frontend interface.
