import { optimize } from './optimizer';
self.onmessage = (e) => self.postMessage(optimize(e.data));
