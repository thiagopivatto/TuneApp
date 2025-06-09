import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

try {
  // Check if mkcert is installed
  try {
    execSync('mkcert -version');
  } catch (error) {
    console.log('Installing mkcert...');
    execSync('npm install -g mkcert');
  }

  // Create certificates directory if it doesn't exist
  const certsDir = path.join(rootDir, 'certs');
  if (!fs.existsSync(certsDir)) {
    fs.mkdirSync(certsDir);
  }

  // Generate certificates
  console.log('Generating certificates...');
  process.chdir(certsDir);
  execSync('mkcert create-ca');
  execSync('mkcert create-cert');

  // Rename and move certificates to root
  fs.renameSync(
    path.join(certsDir, 'cert.key'),
    path.join(rootDir, 'cert.key')
  );
  fs.renameSync(
    path.join(certsDir, 'cert.crt'),
    path.join(rootDir, 'cert.crt')
  );

  // Clean up
  fs.rmSync(certsDir, { recursive: true });

  console.log('SSL certificates generated successfully!');
  console.log('You can now run the development server with HTTPS enabled.');
} catch (error) {
  console.error('Error generating certificates:', error.message);
  process.exit(1);
} 