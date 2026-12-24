import {computeBlock} from './computeBlock.mjs';
self.onmessage=({data})=>computeBlock(data,message=>self.postMessage(message));
