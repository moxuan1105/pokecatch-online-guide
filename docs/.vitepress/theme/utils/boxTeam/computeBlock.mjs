import {simulateBatch} from '../winRate.mjs';

// One synchronous block per message. The owner can terminate even while
// this thread is busy. No Box, user identifiers or errors go to logs.
export function computeBlock(data,send){
  const {jobId,revision,block,input}=data;
  try{
    let last=performance.now();
    const result=simulateBatch(input,partial=>{
      const now=performance.now();
      if(now-last<100)return;
      last=now;
      send({jobId,revision,block,partial});
    });
    send({jobId,revision,block,result});
  }catch(error){
    send({jobId,revision,block,error:error instanceof RangeError?'INVALID_SAMPLE':'COMPUTE_FAILED'});
  }
}
