const http = require('node:http');
const {readFile} = require('node:fs/promises');
const path = require('node:path');

const types = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'text/javascript',
    '.wasm': 'application/wasm'
};

function asset(url) {
    const file = url.split('?')[0];
    if(file === '/') return 'index.html';
    if(file === '/chart.js') return 'node_modules/chart.js/dist/chart.umd.js';
    if(file === '/webgazer.js' || /^\/mediapipe\/face_mesh\/face_mesh[\w.]+$/.test(file)) {
        return 'node_modules/webgazer/dist' + file;
    }
    if(/^\/(index\.html|camera\.html|styles\/main\.css|js\/[a-z-]+\.js)$/.test(file)) {
        return file.slice(1);
    }
}

async function serve(req, res) {
    const file = asset(req.url);
    if(!file || !['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(404).end();
        return;
    }

    try {
        const data = await readFile(path.join(__dirname, file));
        res.writeHead(200, {
            'Content-Type': types[path.extname(file)] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        res.end(data);
    } catch(err) {
        res.writeHead(err.code === 'ENOENT' ? 404 : 500).end();
    }
}

if(require.main === module) {
    http.createServer(serve).listen(8080, '127.0.0.1', () => {
        console.log('FOCAL running at http://localhost:8080');
    });
}

module.exports = serve;
