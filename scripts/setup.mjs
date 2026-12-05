import {randomBytes} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
const sample=await readFile(new URL('../backend/.env.example',import.meta.url),'utf8')
try{await writeFile(new URL('../backend/.env',import.meta.url),sample.replace(/^JWT_SECRET=$/m,'JWT_SECRET='+randomBytes(48).toString('hex')),{flag:'wx',mode:0o600});console.log('Đã tạo backend/.env cho môi trường phát triển.')}catch(e){if(e.code!=='EEXIST')throw e;console.log('Sử dụng backend/.env hiện có.')}
