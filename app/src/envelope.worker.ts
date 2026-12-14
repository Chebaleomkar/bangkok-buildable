import { analyze } from './engineBridge'
self.onmessage = (e) => self.postMessage(analyze(e.data))
