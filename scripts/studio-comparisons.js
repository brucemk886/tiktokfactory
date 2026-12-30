import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {renderTempDir} from './storage-paths.js';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

export function joinVideos(ffmpeg, left, right, output, compact=false) {
  // The right side sets the end time. Pad only the original if it ends early.
  const h=compact?540:768;
  const fit = 'setpts=PTS-STARTPTS,fps=24,scale=-2:'+h+',setsar=1,format=yuv420p';
  const graph = `[0:v:0]${fit},tpad=stop_mode=clone:stop=-1[l];[1:v:0]${fit}[r];[l][r]hstack=inputs=2:shortest=1[out]`;
  return new Promise((resolve,reject)=>{
    const child=spawn(ffmpeg,['-nostdin','-v','error','-y','-threads','2','-i',left,'-threads','2','-i',right,
      '-filter_complex_threads','2','-filter_complex',graph,'-map','[out]','-map','1:a:0?',
      '-c:v','libx264','-threads','3','-preset','veryfast','-crf',compact?'28':'23','-maxrate',compact?'650k':'1500k','-bufsize','3000k',
      '-c:a','aac','-b:a','96k','-movflags','+faststart',output],{windowsHide:true,stdio:'ignore',timeout:900000});
    child.on('error',reject);
    child.on('close',code=>code===0?resolve():reject(Error('FFmpeg 拼接失败 '+code)));
  });
}
export async function makeComparison({settings,ffmpeg,root=process.cwd(),config={}}) {
  const endpoint=settings.url+'/api/worker/', auth={Authorization:'Bearer '+settings.token};
  async function call(route,method='GET',body) {
    for(let n=0;n<3;n++){
      try{
        const r=await fetch(endpoint+route,{method,headers:{...auth,...(body?{'Content-Type':'video/mp4'}:{})},body,redirect:'error',signal:AbortSignal.timeout(300000)});
        if(!r.ok)throw Error('对比视频接口 HTTP '+r.status);
        return r;
      }catch(e){if(n===2||method==='POST')throw e;await sleep(3000);}
    }
  }
  const {job}=await (await call('studio-comparisons/claim','POST')).json();
  if(!job)return false;
  const dir=await mkdtemp(path.join(renderTempDir(root,config,tmpdir()),'studio-pair-'));
  try{
    const [left,right,out]=['left','right','pair'].map(n=>path.join(dir,n+'.mp4'));
    const {pipeline}=await import('node:stream/promises');
    const {createWriteStream}=await import('node:fs');
    for(const [id,file] of [[job.source,left],[job.asset,right]]) {
      const r=await call('studio-covers/'+encodeURIComponent(id)+'/video');
      await pipeline(r.body,createWriteStream(file));
    }
    await joinVideos(ffmpeg,left,right,out);
    let data=await readFile(out);
    if(data.length>95*1024*1024) {await joinVideos(ffmpeg,left,right,out,true);data=await readFile(out);}
    const hash=createHash('sha256').update(data).digest('hex');
    const result=await (await call('studio-comparisons/'+job.lease+'?hash='+hash,'PUT',data)).json();
    if(!result.ok)throw Error('上传未确认');
    console.log('对比视频已完成',Math.round(data.length/1024),'KB');
    return true;
  }finally{await rm(dir,{recursive:true,force:true});}
}

export async function runComparisons(options,once=false) {
  if(spawnSync(options.ffmpeg,['-version'],{windowsHide:true,stdio:'ignore'}).status!==0)throw Error('未找到 FFmpeg');
  for(;;){
    let more=false;
    try{more=await makeComparison(options);}
    catch(e){console.warn('对比视频：',e.message);if(once)throw e;}
    if(!more&&once)return;
    await sleep(more?1000:120000);
  }
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {loadSettings}=await import('./factory-cloud-worker.js');
  const {readConfig}=await import('./video-core.js');
  const {resolveStorageDirs}=await import('./storage-paths.js');
  const root=process.cwd(), config=readConfig(root), settings=loadSettings(resolveStorageDirs(root,config).workDir);
  if(!settings.token||settings.url!=='https://factory.tiktokaitool.com')throw Error('请检查工厂工人配置');
  await runComparisons({settings,root,config,ffmpeg:'ffmpeg'},!process.argv.includes('--watch'));
}
