import {MongoMemoryServer} from 'mongodb-memory-server'
import {mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
const dbPath=fileURLToPath(new URL('../.local/mongo/',import.meta.url))
await mkdir(dbPath,{recursive:true})
const instance=await MongoMemoryServer.create({instance:{dbPath,port:27017,ip:'127.0.0.1',storageEngine:'wiredTiger'},portGeneration:false})
console.log('MongoDB phát triển đang chạy trên 127.0.0.1:27017. Dữ liệu lưu tại .local/mongo.')
async function stop(){await instance.stop({doCleanup:false});process.exit()}
process.on('SIGTERM',stop);process.on('SIGINT',stop)
