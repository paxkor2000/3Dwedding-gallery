import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeMaterials, makeEnvironment, skyTexture, buildShell, H as ROOM_H, FLOOR_HEIGHT, floorY, STAIR, REAR_ARCH, STAIR_HALL } from './gallery-arch.js';
import { buildObjets, blobTexture, animateObjetGlow } from './gallery-objects.js';
import { createAmbient } from './gallery-ambient.js';
import { createFrame, resizeFrame } from './gallery-frame.js';
import { buildGuestCharacter } from './gallery-character.js';
import { createPosterBoard, setPosterText, POSTER_W, POSTER_H, POSTER_Y } from './gallery-poster.js';

// Public site: https://paxkor2000.github.io/3Dwedding-gallery/ — content lives in content.json at the repo root.
// /admin/ verifies a GitHub Fine-grained Personal Access Token (Contents: Read and write) and commits
// content.json through the GitHub Contents API. No token or secret is ever stored in this repository.
const REPO_OWNER = 'paxkor2000';
const REPO_NAME = '3Dwedding-gallery';
const REPO_BRANCH = 'main';
const CONTENT_FILE = 'content.json';
const GITHUB_CONTENTS_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${CONTENT_FILE}`;
const GITHUB_REPO_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`;
const TOKEN_SESSION_KEY = 'gallery-github-token-session';
const TOKEN_LOCAL_KEY = 'gallery-github-token-local';
// Touch-first devices get the joystick and tap-to-read UI regardless of aspect ratio (3:4 tablets included).
const isTouchUI = () => matchMedia('(pointer: coarse)').matches || innerWidth < 701;
const SITE_BASE = location.pathname.includes('/admin') ? `${location.pathname.split('/admin')[0]}/` : location.pathname.slice(0, location.pathname.lastIndexOf('/') + 1);
const ADMIN_ROUTE = location.pathname.replace(/\/index\.html$/,'').replace(/\/$/,'').endsWith('/admin');
const STORAGE_KEY = 'wedding-museum-content-v1';
// ---- 그래픽 품질 프리셋(저사양 GPU 최적화) ----
// balanced(기본): 블룸 절반 해상도 · pixelRatio 1.25 · 그림자 1024 · anisotropy 4
// high: 원래 화질(풀 해상도 블룸 · pixelRatio 1.7 · 그림자 2048 · anisotropy 8), smooth: 블룸·그림자 끔 · pixelRatio 1.0
const QUALITY_STORAGE_KEY='wedding-gallery-quality-v1';
const QUALITY_PRESETS={
 smooth:{label:'부드럽게',pixelRatioCap:1.0,bloom:false,bloomScale:.5,shadowMap:0,anisotropy:2},
 balanced:{label:'균형',pixelRatioCap:1.25,bloom:true,bloomScale:.5,shadowMap:1024,anisotropy:4},
 high:{label:'고화질',pixelRatioCap:1.7,bloom:true,bloomScale:1,shadowMap:2048,anisotropy:8}
};
const QUALITY_CYCLE=['balanced','high','smooth'];
let qualityMode='balanced';
try{const storedQuality=localStorage.getItem(QUALITY_STORAGE_KEY);if(storedQuality&&QUALITY_PRESETS[storedQuality])qualityMode=storedQuality;}catch{}
const qualityPreset=()=>QUALITY_PRESETS[qualityMode]||QUALITY_PRESETS.balanced;
// 실시간 조명 풀: 가까운 조명만 고정 크기 풀에 배정한다(라이트 개수가 항상 같아 셰이더 재컴파일·스터터가 없다).
const POINT_LIGHT_POOL=8,SPOT_LIGHT_POOL=2;
const ROOM_DEFAULTS = [
  {id:'beginning',name:'처음 만난 날',subtitle:'ROOM 01 · THE BEGINNING',description:'서로를 알아가며 천천히 마음을 나누기 시작한 시간',center:0,accent:'#d8c3a1',published:true},
  {id:'our-days',name:'함께한 날들',subtitle:'ROOM 02 · OUR DAYS',description:'여행과 데이트, 평범해서 더 소중했던 하루들',center:12,accent:'#c4b7a0',published:true},
  {id:'next-chapter',name:'다음 페이지',subtitle:'ROOM 03 · THE NEXT CHAPTER',description:'이제 부부로 함께 써 내려갈 새로운 이야기',center:24,accent:'#d9c9a9',published:true},
  {id:'message-room',name:'당신에게 전하는 편지',subtitle:'FINAL ROOM · A MESSAGE TO YOU',description:'와주신 모든 분께 두 사람이 마음을 전합니다',center:36,accent:'#d2b875',published:true}
];
const SECOND_SPACE_ROOMS=ROOM_DEFAULTS.map((room,i)=>({...room,id:`space2-${room.id}`,subtitle:`2F · ROOM 0${i+1}`}));
// 모든 층이 같은 +z 좌표계를 쓴다(수직 적층): 로비 z=-18…-6, ROOM i 중심 z=i*12, 끝벽 z=42.
const roomZ=(spaceId,index)=>index*12;
// 현재 렌더·활성화하는 층 목록(아래 → 위). 2층은 1층 바로 위에 같은 +z 방향으로 겹쳐 쌓인다.
// 3·4층을 올릴 때는 여기에 항목 하나만 더하면 천장·계단·조명·충돌·카메라가 그대로 따라간다.
function activeFloors(){const list=[{level:0,id:'main',rooms:content.rooms,title:{subtitle:'3D WEDDING PHOTO GALLERY',name:content.settings.title||'모두가 행복한 결혼식'}}];if(hasSecondFloor())list.push({level:1,id:'space2',rooms:content.secondSpace.rooms,title:{subtitle:'2F · SPACE 02',name:content.secondSpace.title||'2층 공간'}});return list;}
const floorRooms=level=>{const f=activeFloors().find(x=>x.level===level);return f?f.rooms:content.rooms;};
const floorsOfId=level=>{const f=activeFloors().find(x=>x.level===level);return f?f.id:'main';};
function defaultCredits(){return {title:'A MESSAGE TO YOU',speed:22,showPause:true,blocks:[
 {text:'오늘 이 자리에 함께해 주셔서\n진심으로 고맙습니다.',size:16,space:44},
 {text:'처음 만난 날부터 오늘까지\n함께 쌓아온 모든 순간이\n저희에게는 큰 선물이었습니다.',size:15,space:44},
 {text:'앞으로도 서로 아끼고 사랑하며\n행복하게 살아가겠습니다.',size:15,space:44},
 {text:'소중한 가족과 친구 여러분,\n늘 곁에서 응원해 주셔서 감사합니다.',size:15,space:44},
 {text:'저희의 새로운 시작을\n따뜻한 마음으로 축복해 주세요.',size:15,space:52},
 {text:'최태범 · 이영아',size:24,space:48,signature:true},
 {text:'2026년 11월 21일(토) 오후 6시 40분\n까사그랑데 센트로(건대입구)',size:12,space:48},
 {text:'오늘도, 내일도\n모두가 행복하기를.',size:17,space:65}
]};}
function normalizeCredits(value,fallback=defaultCredits()){
 const source=value||{},base=fallback||defaultCredits(),blocks=Array.isArray(source.blocks)?source.blocks:base.blocks;
 return {...base,...source,blocks:blocks.map(block=>({...block}))};
}
function locationForZ(z){return locationFor(z,0);}
// 층(level: 0=1F, 1=2F, …)과 같은 +z 좌표로 방을 찾는다. 모든 층이 같은 방 배치(z=-6 입구 → 방 4개 → 끝벽 42)를 쓴다.
function locationFor(z,level=0){const fl=activeFloors(),f=fl[Math.max(0,Math.min(fl.length-1,Number(level)||0))],rooms=f.rooms,index=THREE.MathUtils.clamp(Math.floor((z+6)/12),0,rooms.length-1);return {spaceId:f.id,level:f.level,rooms,index,room:rooms[index]||ROOM_DEFAULTS[index],inFinal:index===rooms.length-1};}
const topLevel=()=>activeFloors().length-1;
const TWO_PI=Math.PI*2;
const hasSecondFloor=()=>Boolean(content.secondSpace?.enabled&&content.secondSpace.rooms?.length);
// 계단 진행률 s → 세계 각도(라디안, +z에서 +x 쪽)
const stairAngleFor=s=>STAIR.a0+s*STAIR.delta;
// Notice boards hang on the walls beside the entrance passage that leads into ROOM 01 (-1 = left, 1 = right).
const POSTER_SIDES=[-1,1];
const POSTER_ROOM_ID='welcome';
// Two large 16:9 frames on the entrance hall side walls (hall spans z −18…−6, walls at x=±5.9).
const ENTRANCE_FRAME_SIDES=[-1,1];
const ENTRANCE_FRAME_W=7.2,ENTRANCE_FRAME_H=4.05,ENTRANCE_FRAME_Y=3.0,ENTRANCE_FRAME_Z=-12,ENTRANCE_FRAME_X=5.89;
// The portal wing walls span x=±1.8..±6 on the z=-6 plane (faces at z≈6.13 / ≈5.87). Boards sit on the foyer-side face.
const DEFAULT_CONTENT = {
  settings:{title:'모두가 행복한 결혼식',introTitle:'OUR STORY, IN FRAMES',introCopy:'두 사람의 시간을 모아 작은 전시관을 만들었습니다.\n천천히 둘러보고 가세요.',groom:'최태범',bride:'이영아',date:'2026년 11월 21일(토) 오후 6시 40분',venue:'까사그랑데 센트로(건대입구)',moveSpeed:3.4,cameraHeight:1.45,cameraDistance:3.8,characterScale:1,musicUrl:'',musicVolume:.28,coverPhotoUrl:'',introLinkUrl:'',creditsMusicUrl:'',ogImageUrl:'',ogTitle:'',ogDescription:''},
  rooms:ROOM_DEFAULTS.map(r=>({...r})), photos:[], secondSpace:{enabled:true,title:'2층 공간',rooms:SECOND_SPACE_ROOMS.map(r=>({...r})),photos:[],posters:[],credits:defaultCredits(),creditsMusicUrl:''}, posters:[], entranceFrames:[], credits:defaultCredits()
};
let content = structuredClone(DEFAULT_CONTENT), githubToken=null, githubContentSha=null, githubRemoteAvailable=false;
const app=document.getElementById('app');
const clone=o=>JSON.parse(JSON.stringify(o));
const escapeHtml=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Keep exactly one poster slot per foyer wall (left / right), so the admin always shows both boards.
function normalizePosters(list,{idPrefix='poster-welcome',roomId=POSTER_ROOM_ID}={}){
 const source=Array.isArray(list)?list:[];
 return POSTER_SIDES.map(side=>{const found=source.find(p=>Number(p.side)===side);return {id:found?.id||`${idPrefix}-${side<0?'left':'right'}`,roomId,side,title:found?.title??'',body:found?.body??'',published:found?.published!==false};});
}
// Exactly one entrance frame per hall wall (left / right), with its image URL, title, caption and publish flag.
function normalizeEntranceFrames(list){
 const source=Array.isArray(list)?list:[];
 return ENTRANCE_FRAME_SIDES.map(side=>{const found=source.find(f=>Number(f.side)===side);return {id:found?.id||`frame-welcome-${side<0?'left':'right'}`,side,title:found?.title??'',caption:found?.caption??'',imageUrl:found?.imageUrl??'',published:found?.published!==false};});
}
function normalizeContent(value){
 const base=clone(DEFAULT_CONTENT),input=value||{};
 const secondInput=input.secondSpace||{},secondRooms=SECOND_SPACE_ROOMS.map((fallback,index)=>{const found=(Array.isArray(secondInput.rooms)?secondInput.rooms:[]).find(r=>r.id===fallback.id)||(Array.isArray(secondInput.rooms)?secondInput.rooms[index]:null);return {...fallback,...(found||{}),id:fallback.id,center:index*12};});
 const mainCredits=normalizeCredits(input.credits,base.credits),normalized={...base,...input,settings:{...base.settings,...(input.settings||{})},rooms:Array.isArray(input.rooms)?input.rooms:base.rooms,photos:Array.isArray(input.photos)?input.photos:[],secondSpace:{...base.secondSpace,...secondInput,enabled:secondInput.enabled!==false,rooms:secondRooms,photos:Array.isArray(secondInput.photos)?secondInput.photos:[],credits:normalizeCredits(secondInput.credits,input.credits||base.credits),creditsMusicUrl:secondInput.creditsMusicUrl||''},credits:mainCredits};
 const removedIndex=normalized.rooms.findIndex(r=>r.id==='little-universe');
 if(removedIndex>=0){normalized.rooms.splice(removedIndex,1);const nextRoom=normalized.rooms.find(r=>r.id==='next-chapter')||normalized.rooms[removedIndex];if(nextRoom){if(nextRoom.subtitle?.startsWith('ROOM 04'))nextRoom.subtitle='ROOM 03 · THE NEXT CHAPTER';normalized.photos.forEach(photo=>{if(photo.roomId==='little-universe')photo.roomId=nextRoom.id;});}}
 normalized.rooms.forEach((room,index)=>{room.center=index*12;if(room.id==='next-chapter'&&room.subtitle?.startsWith('ROOM 04'))room.subtitle='ROOM 03 · THE NEXT CHAPTER';});
 normalized.posters=normalizePosters(input.posters);
 normalized.secondSpace.posters=normalizePosters(secondInput.posters,{idPrefix:'poster-space2',roomId:'space2-welcome'});
 normalized.entranceFrames=normalizeEntranceFrames(input.entranceFrames);
 return normalized;
}
function applyOpenGraphSettings(){
 const settings=content.settings||{},title=String(settings.ogTitle||settings.title||document.title),description=String(settings.ogDescription||settings.introCopy||''),image=String(settings.ogImageUrl||settings.coverPhotoUrl||'');
 document.title=title;
 const update=(selector,value)=>{const el=document.querySelector(selector);if(el)el.setAttribute('content',value);};
 update('meta[name="description"]',description);update('meta[property="og:title"]',title);update('meta[property="og:description"]',description);update('meta[property="og:image"]',image);update('meta[property="og:url"]',location.href.split('#')[0]);
 update('meta[name="twitter:title"]',title);update('meta[name="twitter:description"]',description);update('meta[name="twitter:image"]',image);
}
const roomById=id=>content.rooms.find(r=>r.id===id);
const roomNum=id=>Math.max(0,content.rooms.findIndex(r=>r.id===id));

// ---- GitHub content storage: content.json via the GitHub Contents API ----
const githubHeaders = token => ({'Accept':'application/vnd.github+json','Authorization':`Bearer ${token}`,'X-GitHub-Api-Version':'2022-11-28'});
function utf8ToBase64(text){
  const bytes=new TextEncoder().encode(String(text)),chunk=0x8000;let binary='';
  for(let i=0;i<bytes.length;i+=chunk)binary+=String.fromCharCode(...bytes.subarray(i,i+chunk));
  return btoa(binary);
}
function base64ToUtf8(b64){
  const binary=atob(String(b64||'').replace(/\s/g,'')),bytes=new Uint8Array(binary.length);
  for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function readStoredToken(){
  try{return sessionStorage.getItem(TOKEN_SESSION_KEY)||localStorage.getItem(TOKEN_LOCAL_KEY)||'';}catch{return '';}
}
function storeToken(token,remember){
  githubToken=token||null;
  try{sessionStorage.removeItem(TOKEN_SESSION_KEY);localStorage.removeItem(TOKEN_LOCAL_KEY);}catch{}
  if(!token)return;
  try{if(remember)localStorage.setItem(TOKEN_LOCAL_KEY,token);else sessionStorage.setItem(TOKEN_SESSION_KEY,token);}catch{}
}
function clearStoredToken(){storeToken('',false);githubContentSha=null;githubRemoteAvailable=false;}
async function githubFetchContent(token){
  const res=await fetch(`${GITHUB_CONTENTS_URL}?ref=${encodeURIComponent(REPO_BRANCH)}&ts=${Date.now()}`,{headers:githubHeaders(token),cache:'no-store',signal:AbortSignal.timeout(12000)});
  if(!res.ok){const err=new Error(`GitHub 요청 실패 (${res.status})`);err.status=res.status;throw err;}
  return res.json();
}
// Verifies the token by reading content.json. A fine-grained PAT's repo "permissions" object describes the
// account rather than the token, so push:false is only a hint; write permission is confirmed at save time.
async function verifyGithubToken(token){
  try{
    const file=await githubFetchContent(token);
    githubContentSha=file?.sha||null;githubRemoteAvailable=true;
    try{
      const repoRes=await fetch(GITHUB_REPO_URL,{headers:githubHeaders(token),cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(repoRes.ok){
        const repo=await repoRes.json();
        if(repo?.permissions&&repo.permissions.push===false)return {ok:false,code:'readonly',message:'이 토큰에는 쓰기 권한이 없습니다. Fine-grained 토큰의 Contents를 Read and write로 설정해 주세요.'};
      }
    }catch{}
    return {ok:true,file};
  }catch(err){
    const status=err?.status;
    if(status===401)return {ok:false,code:'auth',message:'토큰이 올바르지 않거나 만료되었습니다.'};
    if(status===403)return {ok:false,code:'forbidden',message:'이 토큰에는 저장소 접근 권한이 없습니다. Repository access와 Contents 권한을 확인해 주세요.'};
    if(status===404)return {ok:false,code:'notfound',message:'저장소의 content.json에 접근할 수 없습니다. Repository access에 paxkor2000/3Dwedding-gallery가 포함되고 Contents 권한이 Read and write인지 확인해 주세요.'};
    if(status)return {ok:false,code:'http',message:`GitHub 확인에 실패했습니다 (${status}).`};
    return {ok:false,code:'network',message:'네트워크 오류로 GitHub에 연결하지 못했습니다.'};
  }
}
async function loadContent(){
  let saved=null;try{saved=localStorage.getItem(STORAGE_KEY);}catch{}
  if(saved){try{content={...clone(DEFAULT_CONTENT),...JSON.parse(saved)};}catch{}}
  let loadedRemote=false;
  // In the editor with a token, read the committed content.json straight from GitHub so the latest saved
  // version shows immediately (even while GitHub Pages is still rebuilding) and the file's sha is current.
  const token=ADMIN_ROUTE?(githubToken||readStoredToken()):'';
  if(token){
    try{
      const file=await githubFetchContent(token);
      githubContentSha=file?.sha||null;githubRemoteAvailable=true;
      const raw=file?.content&&file.encoding==='base64'?base64ToUtf8(file.content):await(await fetch(file.download_url,{cache:'no-store',signal:AbortSignal.timeout(8000)})).text();
      const value=JSON.parse(raw);
      if(value&&value.settings){content={...clone(DEFAULT_CONTENT),...value};loadedRemote=true;}
    }catch(err){console.warn('[content] GitHub content.json을 불러오지 못해 공개 파일로 대체합니다.',err);}
  }
  if(!loadedRemote){
    try{
      // Cache-busted so visitors get the newest content.json soon after each GitHub Pages deploy.
      const res=await fetch(`${SITE_BASE}${CONTENT_FILE}?ts=${Date.now()}`,{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(!res.ok)throw Error(`content.json ${res.status}`);
      const value=await res.json();
      if(value&&value.settings)content={...clone(DEFAULT_CONTENT),...value};
    }catch{}
  }
  content=normalizeContent(content);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(content));}catch{}
}
async function saveContent(next){
  content=normalizeContent(next);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(content));}catch{}
  const token=githubToken||'';
  if(!token)return {shared:false,reason:'no-token',message:'GitHub 토큰이 없어 이 기기에만 저장했습니다.'};
  const body=JSON.stringify(content,null,2)+'\n';
  const put=()=>fetch(GITHUB_CONTENTS_URL,{method:'PUT',headers:{...githubHeaders(token),'Content-Type':'application/json'},body:JSON.stringify({message:`Update gallery content (${new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})})`,content:utf8ToBase64(body),branch:REPO_BRANCH,...(githubContentSha?{sha:githubContentSha}:{})}),signal:AbortSignal.timeout(15000)});
  try{
    let res=await put();
    if(res.status===409){
      // Someone (or another tab) committed content.json first: refresh the sha and retry once.
      try{const fresh=await githubFetchContent(token);if(fresh?.sha){githubContentSha=fresh.sha;res=await put();}}catch{}
    }
    if(!res.ok){
      let detail='';try{detail=(await res.json()).message||'';}catch{}
      if(res.status===401)return {shared:false,reason:'auth',message:'GitHub 토큰이 유효하지 않거나 만료되었습니다. 토큰을 다시 입력해 주세요.'};
      if(res.status===403)return {shared:false,reason:'forbidden',message:'토큰에 content.json 쓰기 권한이 없습니다. Fine-grained 토큰의 Contents를 Read and write로 설정해 주세요.'};
      if(res.status===409)return {shared:false,reason:'conflict',message:'다른 곳에서 content.json이 먼저 수정되었습니다. 잠시 후 다시 저장해 주세요.'};
      return {shared:false,reason:'api',message:`GitHub 저장에 실패했습니다${res.status?` (${res.status})`:''}${detail?`: ${detail}`:''}`};
    }
    const saved=await res.json();
    if(saved?.content?.sha)githubContentSha=saved.content.sha;
    githubRemoteAvailable=true;
    return {shared:true};
  }catch{
    return {shared:false,reason:'network',message:'네트워크 오류로 GitHub에 저장하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.'};
  }
}
function toast(message){const el=document.createElement('div');el.className='toast';el.textContent=message;document.body.append(el);setTimeout(()=>el.remove(),3000);}

function renderIntro(){
 app.innerHTML=`<section class="intro" aria-label="전시관 입장 화면"><div class="intro-copy"><div class="eyebrow"><i class="orn"></i>3D WEDDING PHOTO GALLERY<i class="orn"></i></div><h1><span class="intro-title-group"><span class="intro-title-one-line">${escapeHtml(content.settings.title)}</span><span class="intro-tagline">덕분에 잘 마쳤습니다😁</span></span><span class="intro-subtitle">${escapeHtml(content.settings.introTitle)}</span></h1><p>${escapeHtml(content.settings.introCopy).replace(/\n/g,'<br>')}</p><div class="couple-line">${escapeHtml(content.settings.groom)} <span class="amp">&</span> ${escapeHtml(content.settings.bride)}</div><div class="event-meta">축하해주셔서 감사합니다!<br>행복하게 알콩달콩 살겠습니다👨‍👩‍👧‍👧</div><div class="intro-actions"><button class="primary-btn" id="enter-museum">3D 갤러리 입장</button><a class="link-btn" id="intro-link" href="${escapeHtml(content.settings.introLinkUrl||'#')}" target="_blank" rel="noopener"${content.settings.introLinkUrl?'':' aria-disabled="true"'}>모바일 청첩장 보기</a></div><p class="intro-update-note">결혼식 현장 사진 업데이트 되었어요!</p></div><div class="intro-art"><figure class="cover-frame" aria-label="전시 대표 사진"><span class="picture-light"></span><div class="cover-mat">${content.settings.coverPhotoUrl?`<img class="cover-photo" src="${escapeHtml(displayUrl(content.settings.coverPhotoUrl))}" alt="${escapeHtml(content.settings.title)} 대표 사진" onerror="this.style.display='none';this.nextElementSibling.classList.remove('hidden')"><div class="cover-placeholder hidden" aria-hidden="true"><span class="cover-sun"></span><span class="cover-hill"></span><span class="cover-caption">OUR STORY<br>IN FRAMES</span></div>`:`<div class="cover-placeholder" aria-label="관리자에서 대표 사진을 설정할 수 있습니다."><span class="cover-sun"></span><span class="cover-hill"></span><span class="cover-caption">A LITTLE MEMORY<br>WAITING TO BE FRAMED</span></div>`}</div></figure></div><div class="intro-floor" aria-hidden="true"></div></section>`;
 // Music no longer starts on the intro: it begins when the controls guide is closed (see MuseumWorld.closeControls).
 document.getElementById('enter-museum').onclick=event=>{
  if(museumStarting)return;museumStarting=true;event.currentTarget.disabled=true;
  const waiting=document.createElement('div');waiting.className='toast entry-loading-toast';waiting.setAttribute('role','status');waiting.setAttribute('aria-live','polite');waiting.textContent='입장 중입니다.\n잠시만 기다려주세요';document.body.appendChild(waiting);
  // Leave the intro visible beneath the toast for half a second; only then enter the gallery setup flow.
  requestAnimationFrame(()=>setTimeout(()=>{waiting.remove();startMuseum();},300));
 };
}

function galleryFallback(){
  app.innerHTML=`<section class="fallback-gallery"><p class="eyebrow">OUR STORY, IN FRAMES</p><h1>${escapeHtml(content.settings.title)}</h1><p>이 기기에서는 3D 그래픽을 사용할 수 없어 사진 목록으로 안내합니다.</p><div class="fallback-grid">${[...content.photos,...(content.secondSpace?.photos||[])].filter(p=>p.published!==false).map(p=>`<article><img src="${escapeHtml(optimizedPhotoUrl(displayUrl(p.displayUrl||p.dropboxUrl||p.url||'')))}" alt="${escapeHtml(p.alt||p.title||'전시 사진')}" onerror="this.style.opacity='.2'"><b>${escapeHtml(p.title||'우리의 순간')}</b><p>${escapeHtml(p.caption||'')}</p></article>`).join('')}</div><button class="primary-btn" onclick="location.reload()">처음으로</button></section>`;
}
// Dropbox share links: dl.dropboxusercontent.com serves images with CORS headers, which WebGL textures require.
// www.dropbox.com ?raw=1 redirects are not CORS-enabled, so they are kept only as a fallback.
function dropboxCandidates(raw){
  if(!raw)return [];
  try{
    const u=new URL(raw);
    if(!u.hostname.includes('dropbox.com'))return [raw];
    const direct=new URL(u.toString());direct.hostname='dl.dropboxusercontent.com';direct.searchParams.delete('dl');direct.searchParams.delete('raw');
    const directRaw=new URL(direct.toString());directRaw.searchParams.set('raw','1');
    return [direct.toString(),directRaw.toString(),displayUrl(raw)];
  }catch{return [raw];}
}
// Shared CORS-enabled image queue. URLs are registered in display order and drained one group at a time.
const galleryImageCache=new Map(),galleryImageQueue=[],galleryImagePriority=new Map();let galleryImageActive=0,galleryImageActiveGroup=null;
const GALLERY_IMAGE_CONCURRENCY=4;
function optimizedPhotoUrl(raw){
 if(!raw)return '';
 const source=dropboxCandidates(raw)[0]||raw;
 try{const u=new URL(source);const sourcePath=`${u.host}${u.pathname}${u.search}`;return `https://images.weserv.nl/?url=${encodeURIComponent(sourcePath)}&w=1600&h=1600&fit=inside&output=webp&q=78`;}
 catch{return source;}
}
function registerGalleryImage(url,group=Number.MAX_SAFE_INTEGER,startQueue=true){
 if(!url)return Promise.reject(new Error('Missing image URL'));
 if(galleryImageCache.has(url))return galleryImageCache.get(url);
 const promise=new Promise((resolve,reject)=>galleryImageQueue.push({url,group,resolve,reject}));
 galleryImageCache.set(url,promise);
 if(startQueue)pumpGalleryImageQueue();
 return promise;
}
function cachedGalleryImage(url){return registerGalleryImage(url,galleryImagePriority.get(url)??Number.MAX_SAFE_INTEGER);}
function pumpGalleryImageQueue(){
 if(galleryImageActive>=GALLERY_IMAGE_CONCURRENCY||!galleryImageQueue.length)return;
 if(galleryImageActive===0)galleryImageActiveGroup=Math.min(...galleryImageQueue.map(job=>job.group));
 while(galleryImageActive<GALLERY_IMAGE_CONCURRENCY){
  const index=galleryImageQueue.findIndex(job=>job.group===galleryImageActiveGroup);if(index<0)return;
  const [job]=galleryImageQueue.splice(index,1),img=new Image();galleryImageActive++;img.crossOrigin='anonymous';img.decoding='async';
  const done=(ok)=>{galleryImageActive--;if(ok)job.resolve(img);else job.reject(new Error(`Image load failed: ${job.url}`));if(galleryImageActive===0)galleryImageActiveGroup=null;pumpGalleryImageQueue();};
  img.onload=()=>done(true);img.onerror=()=>done(false);img.src=job.url;
 }
}
function preloadMuseumImages(){
 const groups=[
  {sources:content.entranceFrames.filter(f=>f.published!==false).map(f=>f.imageUrl||'')},
  ...content.rooms.map(room=>({sources:room.published===false?[]:content.photos.filter(p=>p.roomId===room.id&&p.published!==false).sort((a,b)=>(a.order||0)-(b.order||0)).map(p=>p.displayUrl||p.dropboxUrl||p.url||'')})),
  ...(content.secondSpace?.enabled?content.secondSpace.rooms.map(room=>({sources:room.published===false?[]:content.secondSpace.photos.filter(p=>p.roomId===room.id&&p.published!==false).sort((a,b)=>(a.order||0)-(b.order||0)).map(p=>p.displayUrl||p.dropboxUrl||p.url||'')})):[])
 ];
 // Register every published photo before pumping, so Three.js requests cannot jump ahead of the intended entrance → room order.
 const seen=new Set();groups.forEach((group,groupIndex)=>{
  for(const raw of group.sources){const url=optimizedPhotoUrl(raw);if(!url||seen.has(url))continue;seen.add(url);galleryImagePriority.set(url,groupIndex);
   for(const fallback of dropboxCandidates(raw))galleryImagePriority.set(fallback,groupIndex);
   registerGalleryImage(url,groupIndex,false);
  }
 });
 pumpGalleryImageQueue();
}
function textureFromImage(img){const tex=new THREE.Texture(img);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;tex.needsUpdate=true;return tex;}
// Load the optimized WebP first; if the image proxy is unavailable, fall back to the public source URL candidates.
function loadPhotoTexture(raw,onLoad,onFail){
 const optimized=optimizedPhotoUrl(raw);
 cachedGalleryImage(optimized).then(img=>onLoad(textureFromImage(img))).catch(async()=>{
  for(const candidate of [...new Set(dropboxCandidates(raw))]){try{const img=await cachedGalleryImage(candidate);onLoad(textureFromImage(img));return;}catch{}}
  onFail&&onFail();
 });
}
// Photo-only zoom for the enlarged view. The photo scales about its centre with a CSS transition.
// Landscape/square: the frame stays fixed and the photo zooms inside it.
// Portrait: the frame GROWS with the photo (width up to the panel's inner width, height up to what fits on screen) so the photo
// always fills it; only once the frame reaches those limits does the photo crop and pan inside.
// Wheel, pinch and double-tap change the scale; drag pans while zoomed. Scale stays within 1x–4x.
function attachPhotoZoom(img){
 const MIN=1,MAX=4;let scale=1,tx=0,ty=0;
 const frame=img.closest('.photo-frame-box'),panel=img.closest('.photo-panel');
 // Portrait sizing, measured lazily: this runs before the image loads, so the panel does not yet have its photo-portrait class.
 let base=null;
 const measure=()=>{
  if(base||!frame||!panel||!img.naturalWidth||!panel.classList.contains('photo-portrait'))return;
  const bw=frame.offsetWidth,bh=frame.offsetHeight;if(!bw||!bh)return;
  const cs=getComputedStyle(panel);
  const fullW=panel.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
  // Room the panel needs besides the frame (padding, title, caption) plus the modal's own padding, so the grown frame stays on screen.
  // The round 닫기 button (and its gap) under the panel also needs room, unless it floats on very short screens.
  const closeRoom=window.innerHeight>520?74:0;
  const capH=Math.max(bh,Math.floor(window.innerHeight-48-closeRoom-(panel.offsetHeight-bh)-4));
  base={bw,bh,fullW:Math.max(bw,fullW),capH};
  // Fix the photo at its fitted 1x pixel size; the transform scale does the zooming from here.
  img.style.width=`${bw}px`;img.style.height=`${bh}px`;
  frame.style.transition='width .12s ease-out,height .12s ease-out';
 };
 // Frame size for the current scale (portrait): hugs the photo until it reaches the width/height limits.
 const frameSize=()=>({w:Math.round(Math.min(base.bw*scale,base.fullW)),h:Math.round(Math.min(base.bh*scale,base.capH))});
 const apply=()=>{
  measure();
  img.style.transform=`translate(${tx}px,${ty}px) scale(${scale})`;img.style.cursor=scale>1?'grab':'';
  if(base){const f=frameSize();frame.style.width=`${f.w}px`;frame.style.height=`${f.h}px`;}
 };
 // Pan limit = how far the scaled photo extends beyond the frame on each side.
 const clampPan=()=>{
  let maxX,maxY;
  if(base){const f=frameSize();maxX=Math.max(0,(base.bw*scale-f.w)/2);maxY=Math.max(0,(base.bh*scale-f.h)/2);}
  else{maxX=(scale-1)*img.clientWidth/2;maxY=(scale-1)*img.clientHeight/2;}
  tx=Math.max(-maxX,Math.min(maxX,tx));ty=Math.max(-maxY,Math.min(maxY,ty));
 };
 const setScale=next=>{scale=Math.max(MIN,Math.min(MAX,next));if(scale===MIN){tx=0;ty=0;}clampPan();apply();};
 img.style.transformOrigin='center center';img.style.transition='transform .12s ease-out';img.style.touchAction='none';img.draggable=false;
 // Mouse wheel: stop the wheel from reaching the page, then zoom in or out a step at a time.
 img.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();setScale(scale*(e.deltaY<0?1.15:1/1.15));},{passive:false});
 // Pointers: one pointer pans while zoomed, two pointers pinch-zoom.
 const pts=new Map();let startDist=0,startScale=1,lastX=0,lastY=0;
 const dist=()=>{const [a,b]=[...pts.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
 img.addEventListener('pointerdown',e=>{e.stopPropagation();img.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});lastX=e.clientX;lastY=e.clientY;if(pts.size===2){startDist=dist();startScale=scale;}img.style.transition='none';});
 img.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size===2&&startDist>0){setScale(startScale*dist()/startDist);}else if(pts.size===1&&scale>1){tx+=e.clientX-lastX;ty+=e.clientY-lastY;lastX=e.clientX;lastY=e.clientY;clampPan();apply();}});
 // Ignore double-click/double-tap for a short time after the viewer opens, so the opening click from the 3D view does not zoom the photo.
 const openedAt=performance.now();const OPEN_GUARD_MS=600;
 // Touch double-tap: touch-action:none can suppress the browser's dblclick, so detect two quick taps here.
 let lastTap={t:0,x:0,y:0};
 const end=e=>{const wasSingleTouch=e.type==='pointerup'&&e.pointerType==='touch'&&pts.size===1&&pts.has(e.pointerId);pts.delete(e.pointerId);if(pts.size<2)startDist=0;if(pts.size===1){const [p]=pts.values();lastX=p.x;lastY=p.y;}img.style.transition='transform .12s ease-out';
  if(wasSingleTouch){const now=performance.now();if(now-openedAt<OPEN_GUARD_MS){lastTap={t:0,x:0,y:0};return;}if(now-lastTap.t<300&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<30){setScale(scale>1?1:2);lastTap.t=0;}else lastTap={t:now,x:e.clientX,y:e.clientY};}};
 img.addEventListener('pointerup',end);img.addEventListener('pointercancel',end);
 // Mouse double-click toggles between 1x and 2x.
 img.addEventListener('dblclick',e=>{e.stopPropagation();if(performance.now()-openedAt<OPEN_GUARD_MS)return;setScale(scale>1?1:2);});
 apply();
 // The image may not have loaded yet when the zoom is attached; measure the frame once the photo's natural size is known.
 if(img.complete&&img.naturalWidth)apply();else img.addEventListener('load',apply);
}
function displayUrl(raw){if(!raw)return '';try{const u=new URL(raw);if(u.hostname.includes('dropbox.com')){u.searchParams.set('raw','1');return u.toString();}return raw;}catch{return raw;}}

let world=null, backgroundAudio=null, soundOn=false, musicStartedOnce=false, museumStarting=false;
// Which track should play: 'main' (기본 음악) or 'credits' (FINAL ROOM 음악). musicMuted remembers a manual mute.
let currentTrack='main', musicMuted=false;
function activeMusicUrl(){if(currentTrack==='credits:space2'&&content.secondSpace?.creditsMusicUrl)return content.secondSpace.creditsMusicUrl;if(currentTrack==='credits:main'&&content.settings.creditsMusicUrl)return content.settings.creditsMusicUrl;return content.settings.musicUrl||'';}
function updateMusicButtons(){const enabled=Boolean(content.settings.musicUrl||content.settings.creditsMusicUrl||content.secondSpace?.creditsMusicUrl);document.querySelectorAll('#sound-toggle,#museum-sound-toggle').forEach(button=>{button.classList.toggle('hidden',!enabled);button.textContent=soundOn?'♪　소리 끄기':'♪　소리 켜기';});}
// Track switch fade length (ms). fadeToken lets a newer action (mute, another room change) cancel a fade in progress.
const TRACK_FADE_MS=1200;
let fadeToken=0;
function fadeAudio(audio,from,to,ms,token){return new Promise(resolve=>{const start=performance.now();const step=now=>{if(token!==fadeToken){resolve(false);return;}const t=Math.min(1,(now-start)/ms);audio.volume=Math.max(0,Math.min(1,from+(to-from)*t));if(t<1)requestAnimationFrame(step);else resolve(true);};requestAnimationFrame(step);});}
async function playBackgroundMusic(fadeIn=false,token=fadeToken){
 const source=displayUrl(activeMusicUrl());if(!source){soundOn=false;updateMusicButtons();return false;}
 // Keep the same HTMLAudioElement for the whole visit. iOS Safari can revoke/deny
 // playback when a new Audio() object is created during a non-gesture room transition.
 if(!backgroundAudio){backgroundAudio=new Audio();backgroundAudio.loop=true;backgroundAudio.preload='auto';backgroundAudio.addEventListener('error',()=>{
  // Ignore a delayed error from the previous URL while Safari is swapping sources.
  if(backgroundAudio&&backgroundAudio.dataset.source===backgroundAudio.src){soundOn=false;updateMusicButtons();}
 });}
 if(backgroundAudio.dataset.source!==source){backgroundAudio.pause();backgroundAudio.dataset.source=source;backgroundAudio.src=source;try{backgroundAudio.load();}catch(e){}}
 const target=Math.max(0,Math.min(1,Number(content.settings.musicVolume?? 0.28)));
 backgroundAudio.volume=fadeIn?0:target;
 try{await backgroundAudio.play();soundOn=true;updateMusicButtons();if(fadeIn)await fadeAudio(backgroundAudio,0,target,TRACK_FADE_MS,token);return true;}catch{
  // Do not replace the element or permanently mark sound as manually muted; the HUD can retry on the next user tap.
  soundOn=false;updateMusicButtons();return false;
 }
}
function toggleBackgroundMusic(){fadeToken++;if(soundOn&&backgroundAudio){backgroundAudio.pause();soundOn=false;musicMuted=true;updateMusicButtons();return;}musicMuted=false;void playBackgroundMusic();}
// Switch between the main track and the FINAL ROOM track. Entering FINAL ROOM starts the credits, leaving restores the main track.
// Cross-fade: fade the current track out, then fade the new track in. Skipped while music is off or not yet started.
async function setMusicTrack(kind,spaceId='main'){
 const nextTrack=kind==='credits'?`credits:${spaceId}`:'main';if(nextTrack===currentTrack)return;
 currentTrack=nextTrack;
 if(!musicStartedOnce||musicMuted)return;
 const token=++fadeToken;
 if(backgroundAudio&&soundOn){
  const ok=await fadeAudio(backgroundAudio,backgroundAudio.volume,0,TRACK_FADE_MS,token);
  if(!ok)return;
  backgroundAudio.pause();soundOn=false;
 }
 await playBackgroundMusic(true,token);
}
// Touch devices only: after the controls guide closes, show both hints side by side for 7 seconds, then fade them out.
let joyToastTimer=null;
function showJoystickToast(){
  const toasts=document.getElementById('joystick-toasts'),lookToast=document.getElementById('look-toast');
  if(!toasts||!lookToast||!matchMedia('(pointer:coarse)').matches)return;
  clearTimeout(joyToastTimer);
  toasts.classList.add('show');
  lookToast.classList.add('show');
  joyToastTimer=setTimeout(()=>{toasts.classList.remove('show');lookToast.classList.remove('show');},7000);
}
// Vertical field of view. Portrait phones keep the reference FOV (73°, tuned on a 390×844 screen).
// Landscape touch screens are shorter, so the FOV narrows to keep the character's on-screen height close to the portrait look.
function cameraFovFor(){
  if(!isTouchUI())return 66;
  if(innerWidth<=innerHeight)return 73;
  const tanRef=Math.tan(THREE.MathUtils.degToRad(73/2))*innerHeight/844;
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2*Math.atan(tanRef)),30,73);
}
function startMuseum(){
 museumStarting=true;world=null;
 app.innerHTML=`<section class="app-shell"><div class="canvas-wrap" id="canvas-wrap"></div><div class="hud" id="hud"><div class="topbar"><a class="brand-chip brand-link" id="museum-invite-link" href="${escapeHtml(content.settings.introLinkUrl||'#')}" target="_blank" rel="noopener"${content.settings.introLinkUrl?'':' aria-disabled="true"'}>청첩장 보기</a><div class="room-chip" id="room-label"><strong>ROOM 01</strong>천천히 둘러보세요</div></div><div class="bottom-hint" id="near-hint">WASD 또는 방향키로 전시관을 둘러보세요</div><div class="mobile-pad" id="mobile-pad" aria-label="이동 조이스틱"><div class="joystick-knob" id="joystick-knob"></div></div><div class="joystick-toasts" id="joystick-toasts" role="status" aria-live="polite"><div class="joystick-toast">조이스틱을 움직여 캐릭터를 이동하세요</div></div><div class="look-toast" id="look-toast" role="status" aria-live="polite"><span class="look-toast-text">화면터치로 시점을 바꿀수 있습니다</span><div class="swipe-guide" aria-hidden="true"><span class="swipe-finger"></span></div></div><div class="bottom-controls"><button class="hud-btn" id="quality-toggle" title="그래픽 품질: 균형 → 고화질 → 부드럽게">그래픽 · 균형</button><button class="hud-btn hidden" id="restart-credits">크레디트 다시 보기</button><button class="hud-btn hidden" id="credits-toggle">일시정지</button><button class="hud-btn hidden" id="museum-sound-toggle">♪　소리 켜기</button></div></div><section class="controls-modal" id="controls-modal" role="dialog" aria-modal="true" aria-labelledby="controls-title"><div class="controls-panel"><p class="eyebrow">WELCOME TO THE GALLERY</p><h2 id="controls-title">천천히 둘러보세요</h2><p class="controls-intro"><strong>키보드</strong>나 <strong>터치</strong>로 캐릭터를 움직여<br>전시관을 관람할 수 있어요.</p><div class="control-list"><div><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd><span class="key-or">또는</span><kbd>방향키</kbd><span class="key-desc">이동</span></div><div><kbd>SHIFT</kbd><span class="key-desc">누른 채 이동 시 속도 1.5배</span></div><div><kbd>마우스 드래그</kbd><span class="key-desc">시선 둘러보기</span></div><div><kbd>E 또는 SPACE</kbd><span class="key-desc">가까운 사진 보기</span></div><div><kbd>마우스휠</kbd><span class="key-or">또는</span><kbd>터치 제스처</kbd><span class="key-desc">화면 확대/축소</span></div></div><button class="primary-btn" id="close-controls">전시관 둘러보기</button></div></section><div id="modal-root"></div></section>`;
  // Begin optimized-image preloading while the controls guide is visible; the gallery reuses the same queued URLs.
  preloadMuseumImages();
  try{world=new MuseumWorld(document.getElementById('canvas-wrap'));}catch(err){console.error('WebGL init failed',err);museumStarting=false;galleryFallback();return;}
  const qualityBtn=document.getElementById('quality-toggle');
  if(qualityBtn){qualityBtn.textContent=`그래픽 · ${qualityPreset().label}`;qualityBtn.onclick=()=>{if(!world)return;const next=QUALITY_CYCLE[(QUALITY_CYCLE.indexOf(qualityMode)+1)%QUALITY_CYCLE.length];world.applyQuality(next);qualityBtn.textContent=`그래픽 · ${QUALITY_PRESETS[next].label}`;toast(`그래픽: ${QUALITY_PRESETS[next].label}`);};}
  document.getElementById('museum-sound-toggle').onclick=toggleBackgroundMusic;
  document.getElementById('restart-credits').onclick=()=>{if(world)world.restartCredits();};
  document.getElementById('credits-toggle').onclick=()=>{if(world)world.toggleCreditsPause();};
}

function placeholderTexture(label,index){
 const c=document.createElement('canvas');c.width=360;c.height=280;const x=c.getContext('2d');
 const g=x.createLinearGradient(0,0,360,280);g.addColorStop(0,'#eee5d6');g.addColorStop(1,'#d9c7ae');x.fillStyle=g;x.fillRect(0,0,360,280);
 x.fillStyle='#fff9';x.fillRect(19,19,322,242);x.strokeStyle='#a98c67';x.lineWidth=3;x.strokeRect(28,28,304,224);
 x.fillStyle='#c2ad8e';x.beginPath();x.arc(180,118,48,0,Math.PI*2);x.fill();x.fillStyle='#a99577';x.beginPath();x.ellipse(180,208,89,53,0,0,Math.PI*2);x.fill();
 x.fillStyle='#fff';x.font='600 13px sans-serif';x.textAlign='center';x.fillText(label.toUpperCase(),180,258);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}

class MuseumWorld{
 constructor(container){
  this.container=container;this.scene=new THREE.Scene();this.scene.background=skyTexture();this.scene.fog=new THREE.Fog('#fbe9f3',28,80);this.obstacles=[];
  this.touch=isTouchUI();this.quality=qualityPreset();this.pixelRatioCap=this.quality.pixelRatioCap;this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;this.camera=new THREE.PerspectiveCamera(66,innerWidth/innerHeight,.1,120);this.renderer=new THREE.WebGLRenderer({antialias:innerWidth>700,alpha:false});this.renderer.setPixelRatio(Math.min(devicePixelRatio,this.pixelRatioCap));this.renderer.setSize(innerWidth,innerHeight);this.renderer.shadowMap.enabled=innerWidth>700&&this.quality.shadowMap>0;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.045;container.appendChild(this.renderer.domElement);this.scene.environment=makeEnvironment(this.renderer);this.scene.environmentIntensity=.34;this.M=makeMaterials();this.applyAnisotropy(this.quality.anisotropy);{const env=this.scene.environment,set=(m,i)=>{m.envMap=env;m.envMapIntensity=i;m.needsUpdate=true;};set(this.M.gold,1.85);set(this.M.floor,.5);set(this.M.marble,.65);set(this.M.porcelain,.8);set(this.M.champagne,1.0);}
  this.clock=new THREE.Clock();this.keys={};this.yaw=0;this.pitch=-.06;this.drag=null;this.nearPhoto=null;this.photoMeshes=[];this.opened=false;this.helpOpen=true;this.creditsActive=false;this.creditsPaused=false;this.creditsStarted=false;this.creditsFrameTimer=0;this.creditOffset=0;this.creditLines=[];this.creditDisplays={};this.creditSpaceId='main';this.activeFinalSpace=null;this.touchVector={x:0,y:0};this.player={x:0,z:-9.8,y:0,level:0};this.stairS=null;this.stairBase=0;this.dividerZs=(()=>{const maxN=Math.max(...activeFloors().map(f=>f.rooms.length)),zs=[];for(let i=0;i<maxN;i++)zs.push((i-1)*12+6);return zs;})();this.animateId=0;this.photoTex=new THREE.TextureLoader();this.initLights();this.buildArchitecture();this.buildCharacter();this.applyShadowPolicy();this.initAmbient();this.initPostProcessing();this.bind();this.resize();this.loop();
 }
 createSkyTexture(){const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;const ctx=canvas.getContext('2d');const sky=ctx.createLinearGradient(0,0,0,512);sky.addColorStop(0,'#4c91d1');sky.addColorStop(.38,'#9dc9ed');sky.addColorStop(.72,'#e4f0f6');sky.addColorStop(1,'#f8f8f3');ctx.fillStyle=sky;ctx.fillRect(0,0,1024,512);for(let i=0;i<9;i++){const x=75+i*123,y=80+(i%3)*55,cloud=ctx.createRadialGradient(x,y,3,x,y,62);cloud.addColorStop(0,'rgba(255,255,255,.82)');cloud.addColorStop(.55,'rgba(255,255,255,.45)');cloud.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=cloud;ctx.fillRect(x-70,y-42,140,84);}const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;texture.mapping=THREE.EquirectangularReflectionMapping;return texture;}
 initLights(){
  // Cool-blush hemisphere fill + warm golden-ivory key with soft shadows + gentle warm rim light for 3D depth.
  this.scene.add(new THREE.HemisphereLight('#fff4fc','#bfa0bd',.67));
  const key=new THREE.DirectionalLight('#fff2ee',1.95);key.castShadow=this.renderer.shadowMap.enabled;const shadowSize=this.quality.shadowMap||1024;key.shadow.mapSize.set(shadowSize,shadowSize);
  const sc=key.shadow.camera;sc.left=-9;sc.right=9;sc.top=9;sc.bottom=-9;sc.near=1;sc.far=100;
  key.shadow.bias=-.00035;key.shadow.normalBias=.024;key.shadow.radius=4;key.position.set(-6,13,-5);this.scene.add(key,key.target);this.keyLight=key;
  const rim=new THREE.DirectionalLight('#fff0e4',.48);rim.position.set(5,9,7);this.scene.add(rim,rim.target);this.rimLight=rim;
  // 2026-12-29 저사양 최적화: 방마다 PointLight 2개(1·2층 합계 22개)를 전부 상시 켜 두면 프래그먼트 셰이더가 매 픽셀마다 22개 조명을 계산한다.
  // 조명의 원래 정의(위치·색·세기·거리·깜빡임 위상)는 그대로 두고, 플레이어에게 가까운 것부터 POINT_LIGHT_POOL개를 고정 크기 풀에 배정해 옮긴다.
  // 풀 크기는 항상 같아서 visible을 껐다 켜는 방식과 달리 셰이더 재컴파일·스터터가 없고, 보고 있는 방 주변의 조명 값은 원래와 같다.
  this.lightDefs={point:[],spot:[]};
  const floors=activeFloors(),lightRooms=floors.flatMap(f=>f.rooms.map((_,i)=>({z:i*12,y:floorY(f.level)})));
  for(const room of lightRooms)for(const x of [-2.6,2.6]){const base=7.6;this.lightDefs.point.push({color:'#ffe4e6',base,distance:16,phase:((room.z*.31+x*.7)%6.283),pos:new THREE.Vector3(x,4.3+room.y,room.z)});}
  // 층마다 로비를 부드럽게 비추는 따뜻한 보조 조명(1층은 위층이 덮어도 어둡지 않게, 2층은 천장까지 밝게).
  for(const f of floors){const y0=floorY(f.level);for(const [x,y,z,base] of [[0,y0+4.2,-14.4,4.2],[0,y0+4.4,-8.4,4.6]])this.lightDefs.point.push({color:'#ffe9dc',base,distance:15,phase:x*.7+z*.3,pos:new THREE.Vector3(x,y,z)});}
  // 뒷선(z=-18) 바깥 오픈 계단실(z<-18): 층별 계단 조명 + 최상부 유리 볼트 아래 채광 — 계단을 조각처럼 밝게 비춘다.
  if(hasSecondFloor()){const tl=topLevel(),hallLights=[];for(let lv=0;lv<tl;lv++)hallLights.push([0,floorY(lv)+4.4,STAIR.cz-2.0,4.6]);hallLights.push([0,floorY(tl)+STAIR_HALL.topClear-.9,STAIR.cz-2.2,4.4]);for(const [x,y,z,base] of hallLights)this.lightDefs.point.push({color:'#ffe6d6',base,distance:16,phase:x*.7+z*.3,pos:new THREE.Vector3(x,y,z)});}
  // 풀: PointLight 8개 + SpotLight 2개(대자보)만 만들어 두고, 매 프레임 가까운 정의를 배정한다(updateLightPool).
  this.roomLights=[];for(let i=0;i<Math.min(POINT_LIGHT_POOL,this.lightDefs.point.length);i++){const l=new THREE.PointLight('#ffe4e6',0,16,2);l.userData.base=0;l.userData.phase=0;this.roomLights.push(l);this.scene.add(l);}
  this.spotLights=[];for(let i=0;i<SPOT_LIGHT_POOL;i++){const l=new THREE.SpotLight('#fff3e6',0,6,Math.PI/9,.7,1.6);l.castShadow=false;this.spotLights.push(l);this.scene.add(l,l.target);}
 }

 initAmbient(){try{this.ambient=createAmbient({scene:this.scene,rooms:content.rooms,secondSpace:content.secondSpace?.enabled?content.secondSpace:null,isMobile:this.touch,reducedMotion:this.reducedMotion});}catch(err){console.warn('[ambient] disabled',err);this.ambient=null;}}
 initPostProcessing(){this.composer=null;this.bloomPass=null;this.buildComposer();}
 buildComposer(){
  if(!this.quality.bloom)return;
  try{
   const composer=new EffectComposer(this.renderer);composer.addPass(new RenderPass(this.scene,this.camera));
   // High threshold + low strength: only HDR highlights (pearls, flames, picture lights, crystal) bloom softly.
   // 블룸은 흐릿한 광택이라 해상도를 낮춰도 시각 차이가 거의 없다: 균형·부드럽게는 절반 해상도(픽셀 부하 1/4), 고화질만 원래 해상도.
   const size=this.renderer.getDrawingBufferSize(new THREE.Vector2()),bs=this.quality.bloomScale;
   const bloom=new UnrealBloomPass(new THREE.Vector2(Math.max(2,Math.round(size.x*bs)),Math.max(2,Math.round(size.y*bs))),this.touch?.13:.16,.38,1.45);composer.addPass(bloom);composer.addPass(new OutputPass());
   this.composer=composer;this.bloomPass=bloom;
  }catch(err){console.warn('[post] bloom disabled; using plain render',err);this.composer=null;this.bloomPass=null;}
 }
 setBloom(on){
  if(on){if(!this.composer)this.buildComposer();}
  else if(this.composer){this.composer.dispose?.();this.composer=null;this.bloomPass=null;this.renderer.setRenderTarget(null);}
 }
 applyAnisotropy(value){
  const a=Math.min(value,this.renderer.capabilities.getMaxAnisotropy());this.maxAniso=a;
  for(const m of Object.values(this.M))for(const k of ['map','roughnessMap','bumpMap']){const t=m[k];if(t&&t.anisotropy!==a){t.anisotropy=a;t.needsUpdate=true;}}
 }
 // 화질 전환: 균형(기본) → 고화질 → 부드럽게. 사용자가 버튼을 누를 때만 호출된다.
 applyQuality(mode){
  const next=QUALITY_PRESETS[mode];if(!next||!this.renderer)return;
  qualityMode=mode;try{localStorage.setItem(QUALITY_STORAGE_KEY,mode);}catch{}
  this.quality=next;this.pixelRatioCap=next.pixelRatioCap;
  const shadowOn=innerWidth>700&&next.shadowMap>0;
  if(this.keyLight){
   const size=next.shadowMap||1024;
   if(this.keyLight.shadow.mapSize.x!==size){this.keyLight.shadow.mapSize.set(size,size);if(this.keyLight.shadow.map){this.keyLight.shadow.map.dispose();this.keyLight.shadow.map=null;}}
   this.keyLight.castShadow=shadowOn;
  }
  if(this.renderer.shadowMap.enabled!==shadowOn){
   this.renderer.shadowMap.enabled=shadowOn;
   // 그림자 개수가 바뀌면 셰이더를 다시 준비해야 한다(버튼을 누를 때 한 번만 일어나도록 평소에는 건드리지 않는다).
   this.scene.traverse(o=>{if(o.isMesh&&o.material){(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{m.needsUpdate=true;});}});
  }
  this.applyAnisotropy(next.anisotropy);
  this.setBloom(next.bloom);
  this.resize();
 }
 // 가까운 조명만 고정 크기 풀에 배정한다(정의의 위치·색·세기·거리·깜빡임 위상을 그대로 복사).
 updateLightPool(){
  const defs=this.lightDefs;if(!defs)return;
  const t=this.elapsed||0,flick=this.reducedMotion?0:.04,px=this.player.x,py=this.player.y+1.4,pz=this.player.z,last=this._lightPoolAt;
  if(!last||Math.abs(last.x-px)+Math.abs(last.y-py)+Math.abs(last.z-pz)>.1){
   this._lightPoolAt={x:px,y:py,z:pz};
   const rank=list=>list.map((d,i)=>{const dx=d.pos.x-px,dy=d.pos.y-py,dz=d.pos.z-pz;return [dx*dx+dy*dy+dz*dz,i];}).sort((a,b)=>a[0]-b[0]).map(v=>v[1]);
   this._lightPoolOrder={point:rank(defs.point),spot:rank(defs.spot)};
  }
  const order=this._lightPoolOrder,pointLights=this.roomLights||[];
  for(let k=0;k<pointLights.length;k++){
   const light=pointLights[k],di=order.point[k],def=di===undefined?null:defs.point[di];
   if(!def){light.userData.base=0;light.intensity=0;continue;}
   if(light.userData.defIndex!==di){light.userData.defIndex=di;light.position.copy(def.pos);light.color.set(def.color);light.distance=def.distance;light.userData.base=def.base;light.userData.phase=def.phase;}
   light.intensity=def.base*(1+flick*Math.sin(t*.62+def.phase));
  }
  const spotLights=this.spotLights||[];
  for(let k=0;k<spotLights.length;k++){
   const light=spotLights[k],di=order.spot[k],def=di===undefined?null:defs.spot[di];
   if(!def){light.userData.base=0;light.intensity=0;continue;}
   if(light.userData.defIndex!==di){light.userData.defIndex=di;light.position.copy(def.pos);light.target.position.copy(def.target);light.color.set(def.color);light.distance=def.distance;light.angle=def.angle;light.penumbra=def.penumbra;light.decay=def.decay;light.userData.base=def.base;}
   light.intensity=def.base;
  }
 }

 updateGlow(dt,t){const k=1-Math.exp(-7*dt),still=this.reducedMotion?0:1;for(const item of this.photoMeshes){const fr=item.frame||{},cone=fr.spotCone||null,pool=fr.floorPool||null;if(!item.highlight&&!item.wallWash&&!item.glow&&!cone&&!pool)continue;const target=item===this.nearPhoto?1:0,cur=item._glow||0,g=cur+(target-cur)*k;item._glow=g;const ph=fr.phase||0;if(item.highlight)item.highlight.material.opacity=.24*g;if(item.wallWash&&item.wallWash.material)item.wallWash.material.color.setScalar(1+.32*g);if(item.glow&&item.glow.userData.base)item.glow.material.color.copy(item.glow.userData.base).multiplyScalar(1+.4*g);if(cone){cone.material.opacity=.54*g*(1+.12*still*Math.sin(t*1.35+ph));cone.visible=g>.005;}if(pool){pool.material.opacity=.62*g*(1+.14*still*Math.sin(t*1.05+ph+1.2));pool.visible=g>.005;}}}
 updateCharacterFx(dt,t){if(!this.eyes.length)return;let b=1;if(!this.reducedMotion){if(this.blinkStart<0&&t>=this.nextBlink){this.blinkStart=t;this.nextBlink=t+3.5+Math.random()*2.2;}if(this.blinkStart>=0){const u=(t-this.blinkStart)/.17;if(u>=1)this.blinkStart=-1;else b=1-.92*Math.sin(Math.PI*u);}}for(const e of this.eyes)e.scale.y=b;}
 mat(color,rough=.8,metal=0){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});}
 box(w,h,d,mat,x,y,z,receive=true){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y,z);m.receiveShadow=receive;m.castShadow=false;this.scene.add(m);return m;}
 createStoneTexture(){const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle='#c7c9ca';ctx.fillRect(0,0,512,512);let seed=9273;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<7200;i++){const alpha=.018+rand()*.055;ctx.fillStyle=`rgba(${rand()>.5?255:45},${rand()>.5?255:45},${rand()>.5?255:45},${alpha})`;const size=1+rand()*2.5;ctx.fillRect(rand()*512,rand()*512,size,size);}ctx.strokeStyle='rgba(104,108,110,.17)';ctx.lineWidth=2;for(let i=1;i<4;i++){ctx.beginPath();ctx.moveTo(i*128,0);ctx.lineTo(i*128,512);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i*128);ctx.lineTo(512,i*128);ctx.stroke();}const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;}
 createConcreteTexture(){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');ctx.fillStyle='#e3e1dc';ctx.fillRect(0,0,512,512);let seed=4117;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};for(let i=0;i<8500;i++){const shade=rand()>.5?255:105;ctx.fillStyle=`rgba(${shade},${shade},${shade-4},${.012+rand()*.05})`;ctx.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*2);}ctx.strokeStyle='rgba(133,130,123,.17)';ctx.lineWidth=2;ctx.strokeRect(2,2,508,508);ctx.beginPath();ctx.moveTo(0,255);ctx.lineTo(512,255);ctx.moveTo(255,0);ctx.lineTo(255,512);ctx.stroke();const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;return tex;}
 buildArchitecture(){
  // Premium gallery shell (marble floor, moldings, arched portals, top-floor glass vault / covered-floor warm ceilings),
  // gilded frames, notice boards, wedding objets — every active floor is built at its own floorY(level) with the same +z plan.
  const floors=activeFloors();
  buildShell(this,this.M,floors,content.settings);
  for(const f of floors){const y0=floorY(f.level);this.buildFrames(f.id);this.buildPosters(f.id);buildObjets(this,this.M,f.rooms,ob=>this.obstacles.push(ob),{spaceId:f.id,level:f.level,y0});this.buildSculptures(f.id);}
  this.buildEntranceFrames();this.buildCreditsDisplay();
 }
 buildArchitectureLegacy(){
  const floor=new THREE.MeshStandardMaterial({color:'#fff',map:this.createStoneTexture(),roughness:.36,metalness:.06}),wall=new THREE.MeshStandardMaterial({color:'#fff',map:this.createConcreteTexture(),roughness:.91}),ceilingMat=this.mat('#c3c5c7',.82),trim=this.mat('#c3c5c7',.62,.08),dark=this.mat('#9c9a94',.7),floorRunner=this.mat('#c3c5c7',.3,.08);
  for(let i=0;i<content.rooms.length;i++){const z=i*12;this.box(12,.22,12,floor,0,-.12,z);this.box(.16,4.8,12,wall,-6,2.4,z);this.box(.16,4.8,12,wall,6,2.4,z);
   // Wall skirting and cool gray perimeter ceiling panels match the third-room palette.
   for(const sx of [-1,1]){this.box(.24,.23,12,trim,sx*5.89,.18,z);this.box(.2,.18,12,ceilingMat,sx*5.88,4.55,z);this.box(.72,.12,12,ceilingMat,sx*5.34,4.73,z);}
   // Open central skylight with a light architectural pergola frame; blue sky remains visible above.
   this.box(.18,.14,12,trim,-5.7,4.67,z);this.box(.18,.14,12,trim,5.7,4.67,z);
   for(const offset of [-5.85,-2,2,5.85])this.box(11.45,.12,.16,trim,0,4.66,z+offset);
   const glass=new THREE.Mesh(new THREE.PlaneGeometry(2.15,9.4),new THREE.MeshBasicMaterial({color:'#a8d6f5',transparent:true,opacity:.14,side:THREE.DoubleSide,depthWrite:false}));glass.rotation.x=-Math.PI/2;glass.position.set(-3.65,4.53,z);this.scene.add(glass);
   const glass2=glass.clone();glass2.material=glass.material;glass2.position.x=3.65;this.scene.add(glass2);
   // Identical gray stone runner in every room; no alternating floor palette.
   this.box(2.8,.012,12,floorRunner,0,.006,z,false);
   if(i<content.rooms.length-1)this.makeRoomPlaque(i,z);
  }
  // Portal divider wings plus a framed overhead baffle span the opening without blocking the walking route.
  for(let i=0;i<content.rooms.length-1;i++){const z=i*12+6;for(const sx of [-1,1]){this.box(4.2,4.8,.26,wall,sx*3.9,2.4,z);this.box(.2,4.82,.25,trim,sx*2.05,2.4,z);this.box(.2,.3,4.1,trim,sx*3.9,4.62,z);}this.box(3.92,1.02,.34,trim,0,3.91,z);this.box(3.72,.82,.12,wall,0,3.91,z-.235);this.makePortalName(i,z,false);this.makePortalName(i,z,true);}
  // Entrance framing, with a wide clear central path.
  this.box(.22,4.8,.24,trim,-2.3,2.4,-6);this.box(.22,4.8,.24,trim,2.3,2.4,-6);this.box(4.8,.26,.24,trim,0,4.6,-6);
  this.box(12,4.8,.2,wall,0,2.4,content.rooms.length*12-6);
  this.buildFrames();this.buildSculptures();this.buildCreditsDisplay();
 }
 makePortalName(dividerIndex,z,reverse){const destinationIndex=reverse?dividerIndex:dividerIndex+1,room=content.rooms[destinationIndex];if(!room)return;const canvas=document.createElement('canvas');canvas.width=640;canvas.height=160;const ctx=canvas.getContext('2d');ctx.fillStyle='#e8e4db';ctx.fillRect(0,0,640,160);ctx.strokeStyle='#a98b5d';ctx.lineWidth=4;ctx.strokeRect(9,9,622,142);ctx.fillStyle='#a9895d';ctx.font='600 19px sans-serif';ctx.textAlign='center';ctx.letterSpacing='5px';ctx.fillText((room.subtitle||'OUR STORY').toUpperCase(),320,58);ctx.letterSpacing='0px';ctx.fillStyle='#352f28';ctx.font='500 39px serif';ctx.fillText(room.name,320,112);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;const board=new THREE.Mesh(new THREE.PlaneGeometry(3.48,.72),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}));board.position.set(0,3.91,z+(reverse ? 0.235 : -0.305));board.rotation.y=reverse?0:Math.PI;this.scene.add(board);}
 makeRoomPlaque(i,z){const room=content.rooms[i]||ROOM_DEFAULTS[i];const c=document.createElement('canvas');c.width=512;c.height=160;const g=c.getContext('2d');g.fillStyle='#f7f1e5';g.fillRect(0,0,512,160);g.strokeStyle='#c3a77c';g.lineWidth=3;g.strokeRect(8,8,496,144);g.fillStyle='#a5865c';g.font='600 21px sans-serif';g.textAlign='center';g.fillText((room.subtitle||'ROOM').toUpperCase(),256,58);g.fillStyle='#3b342b';g.font='500 34px serif';g.fillText(room.name,256,111);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2.25,.7),new THREE.MeshBasicMaterial({map:t}));mesh.position.set(0,3.15,z+4.4);this.scene.add(mesh);}
 buildFrames(spaceId='main'){
  // 층 id('main'=1F, 'space2'=2F …)만으로 그 층의 방·사진을 1층과 똑같은 +z 배치로 그린다(yOff=floorY(level)).
  const isTwin=spaceId==='space2',galleryRooms=isTwin?content.secondSpace.rooms:content.rooms,photoList=isTwin?content.secondSpace.photos:content.photos,yOff=floorY(isTwin?1:0);
  galleryRooms.forEach((room,ri)=>{
   if(room.published===false)return;
   const zc=roomZ(spaceId,ri),photos=photoList.filter(p=>p.roomId===room.id&&p.published!==false).sort((a,b)=>(a.order||0)-(b.order||0));
   const slots=[];
   // Four enlarged frames on each long gallery wall, evenly spaced.
   for(const side of [-1,1])for(let slot=0;slot<4;slot++)slots.push({wall:'side',x:side*5.89,z:ri*12-3.6+slot*2.4,side,slot,rotation:side===-1?Math.PI/2:-Math.PI/2});
   // Each room has two rear-divider wing frames facing into that room. FINAL ROOM previously omitted these two slots.
   const isFinalRoom=ri===galleryRooms.length-1;
   for(const side of [-1,1]){
    if(!isFinalRoom)slots.push({wall:'partition-front',x:side*4,z:zc+5.83,side,slot:0,rotation:Math.PI});
    // "back" means the entry-side partition (faces +z into this room).
    slots.push({wall:'partition-back',x:side*4,z:zc-5.83,side,slot:0,rotation:0});
   }
   // Placement: a photo can pin itself to one wall spot (wall + side + slot); pinned photos take their spot first.
   // Unpinned photos ("자동 배치" or older entries) fill the remaining free spots of their wall type, in list order.
   const normWall=p=>{const wall=p.wall==='partition'?'partition-front':(p.wall||'side');return isFinalRoom?(wall==='partition-back'?'partition-back':'side'):wall;};
   const keyOf=(wall,side,slot)=>`${wall}|${Number(side)}|${Number(slot)}`;
   const taken=new Map(),unpinned=[];
   for(const p of photos){
    const wall=normWall(p),side=Number(p.side),slot=Number(p.slot);
    const pinned=(side===-1||side===1)&&(wall==='side'?(slot>=0&&slot<4):slot===0);
    if(pinned&&!taken.has(keyOf(wall,side,slot))){taken.set(keyOf(wall,side,slot),p);continue;}
    unpinned.push({p,wall});
   }
   const assignedBySpot=new Map();
   for(const spot of slots)assignedBySpot.set(spot,taken.get(keyOf(spot.wall,spot.side,spot.slot))||null);
   for(const spot of slots){if(assignedBySpot.get(spot))continue;const idx=unpinned.findIndex(u=>u.wall===spot.wall);if(idx>=0)assignedBySpot.set(spot,unpinned.splice(idx,1)[0].p);}
   // Overflow: leftover photos fill every still-empty spot in this room, including both faces of its divider.
   // partition-back faces point into this room, so using them cannot place photos across room boundaries.
   for(const spot of slots){if(assignedBySpot.get(spot)||!unpinned.length)continue;assignedBySpot.set(spot,unpinned.shift().p);}
   if(unpinned.length)console.warn(`[gallery] ${room.name}: ${unpinned.length}장은 배치할 칸이 없어 표시되지 않습니다.`);
   slots.forEach((spot,j)=>{
    const photo=assignedBySpot.get(spot)||{id:`placeholder-${room.id}-${spot.wall}-${j}`,roomId:room.id,wall:spot.wall,title:'사진을 등록해 주세요',caption:'관리자에서 사진과 이야기를 추가할 수 있습니다.',placeholder:true,published:true};
    const portrait=j%3===1,w=portrait?1.24:1.62,h=portrait?1.58:1.28,centerY=2.42-(spot.slot%2)*.12+yOff;
    const fr=createFrame(this.M,w,h,placeholderTexture(room.name,j)),group=fr.group,image=fr.image,highlight=fr.highlight;group.position.set(spot.x,centerY,spot.z);group.rotation.y=spot.rotation;this.scene.add(group);if(fr.floorPool)fr.floorPool.position.y=.016-centerY;
    const partitionOffset=spot.wall==='partition-front'?-.16:spot.wall==='partition-back'?.16:-spot.side*.15;const anchorPosition=new THREE.Vector3(spot.x,centerY,spot.z+partitionOffset);
    // Partition frames sit on the room side of their wall, so the anchor offset points into the room in both cases.
    const anchor=new THREE.Object3D();anchor.position.copy(anchorPosition);this.scene.add(anchor);
    const item={data:photo,group,image,highlight,anchor,frame:fr,position:anchorPosition,width:w,height:h,roomIndex:ri,spaceId};this.photoMeshes.push(item);
    const url=photo.displayUrl||photo.dropboxUrl||photo.url;
    if(url&&!photo.placeholder){loadPhotoTexture(url,tex=>{tex.colorSpace=THREE.SRGBColorSpace;image.material.map=tex;image.material.color.set('#ffffff');image.material.needsUpdate=true;const ratio=tex.image.width/tex.image.height,maxW=1.48,maxH=1.42,photoW=ratio>=1?maxW:maxH*ratio,photoH=ratio>=1?maxW/ratio:maxH;resizeFrame(fr,photoW,photoH);item.width=photoW;item.height=photoH;},()=>{image.material.map=placeholderTexture(room.name,j);image.material.needsUpdate=true;});}
   });
  });
 }
 buildPosters(spaceId='main'){
  // 대자보는 모든 층의 로비 끝, 포털(z=-6) 좌우 가벽에 걸린다: 1F는 ROOM 01 입구, 2F는 2F 포털 입구. z=-6.15, 로비 쪽(-z)을 향한다.
  const isTwin=spaceId==='space2',posters=isTwin?content.secondSpace.posters:content.posters,yOff=floorY(isTwin?1:0),baseY=POSTER_Y+yOff;
  for(const side of POSTER_SIDES){
   const entry=posters.find(p=>Number(p.side)===side)||{};
   if(entry.published===false)continue;
   const title=String(entry.title||'').trim(),body=String(entry.body||'').trim(),data={title:title||'대자보',body:body||'내용을 준비하고 있어요',placeholder:!title&&!body};
   const x=side*3.9,z=-6.15,faceOffset=-1,board=createPosterBoard(this.M,data);
   board.group.position.set(x,baseY,z);board.group.rotation.y=Math.PI;this.scene.add(board.group);
   // 대자보 스포트라이트는 풀(2개)에 배정할 정의로만 남긴다(4개 상시 → 플레이어에게 가까운 2개만 활성).
   this.lightDefs.spot.push({color:'#fff3e6',base:14,distance:6,angle:Math.PI/9,penumbra:.7,decay:1.6,pos:new THREE.Vector3(x,baseY+1.9,z+faceOffset*.9),target:new THREE.Vector3(x,baseY,z)});
   const item={kind:'poster',data,group:board.group,image:board.image,highlight:board.highlight,frame:board.frame,position:new THREE.Vector3(x,baseY,z+faceOffset*.7),width:POSTER_W,height:POSTER_H,roomIndex:0,spaceId:isTwin?'space2':'main'};
   this.photoMeshes.push(item);document.fonts?.ready.then(()=>setPosterText(item,data));
  }
 }
 buildEntranceFrames(){
  // Large 16:9 frames on the entrance hall side walls, facing the hall centre (left wall → +X, right wall → −X).
  for(const side of ENTRANCE_FRAME_SIDES){
   const entry=content.entranceFrames.find(f=>Number(f.side)===side)||{};
   const published=entry.published!==false;
   const x=side*ENTRANCE_FRAME_X,y=ENTRANCE_FRAME_Y,z=ENTRANCE_FRAME_Z;
   const fr=createFrame(this.M,ENTRANCE_FRAME_W,ENTRANCE_FRAME_H,placeholderTexture('WELCOME',side<0?0:1));
   fr.group.position.set(x,y,z);
   fr.group.rotation.y=side<0?Math.PI/2:-Math.PI/2;
   if(fr.floorPool)fr.floorPool.position.y=.016-y;
   fr.group.visible=published;
   this.scene.add(fr.group);
   if(!published)continue;
   // Same photo model as the gallery frames, so E / SPACE / tap open the enlarged view.
   const url=String(entry.imageUrl||'').trim();
   const data={id:entry.id,title:entry.title||'입구 액자',caption:entry.caption||'',alt:entry.title||'입구 액자',url,displayUrl:displayUrl(url),placeholder:!url};
   // span = half the frame length along z, so proximity is measured to the nearest point of the wide frame.
   const item={kind:'entrance',data,group:fr.group,image:fr.image,highlight:fr.highlight,frame:fr,position:new THREE.Vector3(x,y,z),span:ENTRANCE_FRAME_W/2,width:ENTRANCE_FRAME_W,height:ENTRANCE_FRAME_H,roomIndex:0,spaceId:'main'};
   this.photoMeshes.push(item);
   if(url)loadPhotoTexture(url,tex=>{tex.colorSpace=THREE.SRGBColorSpace;fr.image.material.map=tex;fr.image.material.color.set('#ffffff');fr.image.material.needsUpdate=true;},()=>{});
  }
 }
 buildSculptures(spaceId='main'){
  const isTwin=spaceId==='space2',galleryRooms=isTwin?content.secondSpace.rooms:content.rooms,palettes=[['#b35d47','#d6c0a1'],['#668ea0','#c7baa3'],['#bd8050','#879599'],['#a37b55','#c6b493']];
  const pedestalMat=this.mat('#dedbd4',.42),baseMat=this.mat('#aaa7a0',.55,.12);
  // The sculptural objet plinths (rings, heart, bouquet, candelabra, cloche) already occupy the side aisles;
  // keeping a second pedestal at the same spot buried the objets, so only the planters below are added here.
  // A few leafy planters soften the stone-and-concrete gallery without narrowing the central route.
  for(let roomIndex=0;roomIndex<galleryRooms.length;roomIndex++){
   const yOff=floorY(isTwin?1:0),x=roomIndex%2===0?-4.75:4.75,z=roomIndex*12+(roomIndex%2===0?3.1:-3.1),pot=new THREE.Group();pot.position.set(x,yOff,z);this.scene.add(pot);
   const clay=this.mat('#b58c68',.78),green=this.mat('#667d61',.82);const bowl=new THREE.Mesh(new THREE.CylinderGeometry(.34,.25,.48,12),clay);bowl.position.y=.24;pot.add(bowl);
   for(let n=0;n<5;n++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),green);const angle=n*Math.PI*2/5;leaf.position.set(Math.cos(angle)*.22,.66+(n%2)*.12,Math.sin(angle)*.22);leaf.scale.set(.55,1.9,.48);leaf.rotation.z=Math.cos(angle)*.34;leaf.rotation.y=angle;pot.add(leaf);}
   this.obstacles.push({x,z,radius:.48,floor:isTwin?'space2':'main'});
  }
 }
 buildCreditsDisplay(){
  const width=1200,height=840,brass=this.M.gold,dark=this.mat('#211c17',.55,.12),spaces=[{id:'main',rooms:content.rooms},{id:'space2',rooms:content.secondSpace?.enabled?content.secondSpace.rooms:null}].filter(item=>item.rooms);
  for(const space of spaces){
   const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
   const group=new THREE.Group(),endZ=space.rooms.length*12-6.03;group.position.set(0,2.75+floorY(space.id==='space2'?1:0),endZ);group.rotation.y=Math.PI;this.scene.add(group); // 모든 층의 끝벽(z=42)에 같은 자리, 방문자를 향해(-z)
   const frame=new THREE.Mesh(new THREE.BoxGeometry(6.05,4.12,.18),brass);group.add(frame);for(const [fw,fh,fz] of [[6.3,4.37,-.02],[6.55,4.62,-.06]]){const outer=new THREE.Mesh(new THREE.BoxGeometry(fw,fh,.1),this.M.ivory);outer.position.z=fz;group.add(outer);}
   const backing=new THREE.Mesh(new THREE.BoxGeometry(5.82,3.89,.06),dark);backing.position.z=.115;group.add(backing);
   const screen=new THREE.Mesh(new THREE.PlaneGeometry(5.62,3.69),new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,toneMapped:false}));screen.position.z=.16;group.add(screen);
   this.creditDisplays[space.id]={canvas,context:canvas.getContext('2d'),texture,group,offset:0,ended:false};
  }
  this.useCreditsSpace('main');this.prepareCreditLayout();this.paintCredits();
 }
 activeCredits(){return this.creditSpaceId==='space2'?(content.secondSpace?.credits||content.credits):content.credits;}
 useCreditsSpace(spaceId='main'){
  const display=this.creditDisplays[spaceId]||this.creditDisplays.main;if(!display)return;
  this.creditSpaceId=display===this.creditDisplays.space2?'space2':'main';this.creditCanvas=display.canvas;this.creditContext=display.context;this.creditTexture=display.texture;this.creditOffset=display.offset||0;this.creditsEnded=!!display.ended;
 }
 prepareCreditLayout(){
  const credits=this.activeCredits(),ctx=this.creditContext,maxWidth=this.creditCanvas.width-190;
  this.creditLines=(credits.blocks||[]).map(block=>{
   const fontSize=Math.max(22,Math.min(62,(Number(block.size)||15)*2.05));ctx.font=`${fontSize}px "Noto Serif KR", serif`;
   const lines=[];for(const paragraph of String(block.text||'').split(String.fromCharCode(10))){if(!paragraph){lines.push('');continue;}let line='';for(const char of paragraph){const test=line+char;if(line&&ctx.measureText(test).width>maxWidth){lines.push(line);line=char;}else line=test;}if(line)lines.push(line);}
   return {lines,fontSize,signature:!!block.signature,space:Math.max(10,Number(block.space)||44)*1.7,lineHeight:fontSize*1.65};
  });
  // Ending message: kept out of the scrolling blocks. It rises from below and locks at the screen centre.
  this.endingLines=[{text:'함께해 주셔서 고맙습니다',size:50,signature:false},{text:`${content.settings.groom||''} · ${content.settings.bride||''}`,size:35,signature:true}];
  this.endingLines.forEach(item=>{item.font=`${item.signature?'600':'400'} ${item.size}px "Noto Serif KR", serif`;item.lineHeight=item.size*1.65;});
  this.creditContentHeight=this.creditLines.reduce((sum,b)=>sum+b.lines.length*b.lineHeight+b.space,0);
 }
 paintCredits(){
  if(!this.creditContext)return;const ctx=this.creditContext,w=this.creditCanvas.width,h=this.creditCanvas.height;
  const bg=ctx.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#17130f');bg.addColorStop(.5,'#292117');bg.addColorStop(1,'#17130f');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  ctx.textAlign='center';const title=String(this.activeCredits().title||'').trim();if(title){ctx.fillStyle='#e4c78d';ctx.font='500 30px "Noto Serif KR", serif';ctx.fillText(title,w/2,66);}
  let y=h+70-this.creditOffset;
  for(const block of this.creditLines){ctx.fillStyle=block.signature?'#e4c78d':'#f5ecdc';ctx.font=`${block.signature?'600':'400'} ${block.fontSize}px "Noto Serif KR", serif`;for(const line of block.lines){if(line)ctx.fillText(line,w/2,y);y+=block.lineHeight;}y+=block.space;}
  // Ending: enters from the bottom with the scroll and stops at the centre (h*0.5), where it stays fixed.
  // Before it reaches the centre it moves up with the scroll; afterwards it is pinned there while the blocks continue past it.
  // The ending's flow position sits right after the last credit block (h+70 + total block height), so it follows the last block.
  const lockY=h*.5;
  const endingY=Math.max(lockY,h+70+this.creditContentHeight-this.creditOffset);
  let ly=endingY;
  for(const item of this.endingLines){ctx.fillStyle=item.signature?'#e4c78d':'#f7ead4';ctx.font=item.font;ctx.fillText(item.text,w/2,ly);ly+=item.lineHeight*1.25;}
  // Stop scrolling once every block has left the screen; the locked ending stays on the last painted frame.
  if(this.creditOffset>=h+this.creditContentHeight+120)this.creditsEnded=true;
  this.creditTexture.needsUpdate=true;
 }
 applyShadowPolicy(){
  // 2026-12-25 사용자 지시: 오브제·건축물(화병, 꽃, 액자, 기둥, 포털, 대자보, 디딤판, 난간, 벽 등)의 그림자 효과는 모두 제거하고
  // 캐릭터(플레이어) 메시의 그림자만 남긴다. 씬 전체를 한 번 훑어 캐릭터 밖의 메시는 절대 그림자를 드리우지 않게 확정한다.
  if(!this.character)return;
  const keep=new Set();this.character.traverse(o=>keep.add(o));
  this.scene.traverse(o=>{if(o.isMesh)o.castShadow=keep.has(o);});
 }
 buildCharacter(){
  this.character=new THREE.Group();this.character.scale.setScalar(Number(content.settings.characterScale)||1);this.character.position.set(this.player.x,this.player.y,this.player.z);this.scene.add(this.character);
  // Stylised guest character (white blouse, black skirt, bun hair) from js/gallery-character.js.
  const built=buildGuestCharacter(this.character,this.M);this.bodyMesh=built.bodyMesh;this.arms=built.arms;this.legs=built.legs;this.tailGroup=built.tailGroup;this.headGroup=built.headGroup||null;this.eyes=built.eyes||[];this.blinkStart=-1;this.nextBlink=2.6;return;
  const fur=(color,rough=.72)=>new THREE.MeshPhysicalMaterial({color,roughness:rough,sheen:1,sheenRoughness:.55,sheenColor:new THREE.Color('#ffd8a0'),clearcoat:.08});const orange=fur('#e9822c'),gold=fur('#f3a443'),cream=fur('#fbf1de',.85),dark=new THREE.MeshPhysicalMaterial({color:'#241b19',roughness:.18,clearcoat:1}),pink=fur('#d98d82',.8),amber=this.mat('#b9692a',.35),satin=new THREE.MeshPhysicalMaterial({color:'#f3e4bf',roughness:.28,metalness:.35,sheen:1,sheenColor:new THREE.Color('#fff')}),goldMetal=this.M.gold,blush=new THREE.MeshStandardMaterial({color:'#f2b5ad',roughness:.85,transparent:true,opacity:.55,depthWrite:false});
  const sphere=(parent,material,position,scale)=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,24,20),material);mesh.position.set(...position);mesh.scale.set(...scale);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
  const capsule=(parent,material,radius,length,position,rotation=[0,0,0])=>{const mesh=new THREE.Mesh(new THREE.CapsuleGeometry(radius,length,6,12),material);mesh.position.set(...position);mesh.rotation.set(...rotation);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
  const addFaceLine=(parent,points,r=.012)=>{const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,18,r,7,false),dark);mesh.castShadow=true;parent.add(mesh);return mesh;};
  // Rounded orange body and pale belly; dark markings are reserved for the face only.
  this.bodyMesh=sphere(this.character,orange,[0,.77,-.015],[.43,.62,.34]);sphere(this.character,cream,[0,.72,.292],[.285,.48,.105]);
  // Large friendly tiger head, ears, white cheeks and readable face.
  sphere(this.character,orange,[0,1.47,.12],[.38,.39,.34]);
  for(const s of [-1,1]){
   sphere(this.character,gold,[s*.275,1.72,.08],[.14,.16,.12]);sphere(this.character,pink,[s*.278,1.73,.175],[.073,.092,.035]);sphere(this.character,cream,[s*.125,1.56,.407],[.105,.084,.045]);
   sphere(this.character,amber,[s*.125,1.555,.447],[.052,.06,.024]);sphere(this.character,dark,[s*.125,1.555,.467],[.022,.039,.014]);sphere(this.character,dark,[s*.285,1.39,.31],[.12,.16,.1]);
   sphere(this.character,cream,[s*.17,1.35,.378],[.16,.13,.13]);
  }
  sphere(this.character,cream,[0,1.3,.43],[.18,.12,.14]);sphere(this.character,dark,[0,1.39,.557],[.105,.071,.058]);sphere(this.character,pink,[0,1.401,.603],[.056,.03,.018]);
  // Premium finishing: eye glints, blush cheeks, champagne satin bow tie with a gold pin, blush-rose boutonniere and a soft ground shadow.
  for(const s of [-1,1]){sphere(this.character,new THREE.MeshBasicMaterial({color:'#fff'}),[s*.125+.012,1.572,.478],[.008,.009,.005]);sphere(this.character,blush,[s*.27,1.38,.43],[.075,.045,.02]);}
  {const bow=new THREE.Group();bow.position.set(0,1.17,.385);this.character.add(bow);for(const s of [-1,1]){const wing=new THREE.Mesh(new THREE.ConeGeometry(.095,.17,4,1),satin);wing.rotation.z=s*Math.PI/2;wing.position.x=s*.095;wing.scale.set(1,1,.5);bow.add(wing);}sphere(bow,goldMetal,[0,0,.012],[.04,.04,.035]);const rose=new THREE.Group();rose.position.set(-.2,.83,.32);this.character.add(rose);sphere(rose,fur('#f4c4bd',.6),[0,0,0],[.055,.055,.04]);sphere(rose,fur('#ffe5e0',.6),[0,0,.02],[.03,.03,.025]);sphere(rose,this.M.leaf,[-.05,-.04,-.005],[.04,.02,.015]).rotation.z=.6;}
  {const collar=new THREE.Mesh(new THREE.TorusGeometry(.2,.045,12,36),satin);collar.rotation.x=Math.PI/2;collar.position.set(0,1.2,.04);collar.scale.set(1.15,1,1);this.character.add(collar);
   const crown=new THREE.Group();crown.position.set(0,1.84,.1);this.character.add(crown);for(let k=0;k<7;k++){const a=(k/6-.5)*1.7;const petal=new THREE.Mesh(new THREE.IcosahedronGeometry(.032,1),k%2?fur('#f4c4bd',.6):fur('#fffaf2',.6));petal.position.set(Math.sin(a)*.26,Math.cos(a)*.05-.02,Math.cos(a)*.1-.02);crown.add(petal);const lf=new THREE.Mesh(new THREE.SphereGeometry(.02,8,6),this.M.leaf);lf.scale.set(2,.7,1);lf.position.set(Math.sin(a+.12)*.26,Math.cos(a)*.05-.03,Math.cos(a)*.1);crown.add(lf);}}
  {const sh=new THREE.Mesh(new THREE.CircleGeometry(.6,32),new THREE.MeshBasicMaterial({map:blobTexture(),transparent:true,depthWrite:false}));sh.rotation.x=-Math.PI/2;sh.position.y=.01;this.character.add(sh);}
  // A small smiling mouth, freckles and whiskers add a warm animated mascot expression.
  addFaceLine(this.character,[[-.075,1.25,.535],[0,1.22,.56],[.075,1.25,.535]],.012);
  for(const s of [-1,1]){for(let j=0;j<3;j++)sphere(this.character,dark,[s*(.115+j*.035),1.32-(j%2)*.035,.51],[.012,.012,.009]);for(let j=0;j<2;j++)addFaceLine(this.character,[[s*.2,1.33-j*.05,.46],[s*.34,1.36-j*.11,.48],[s*.4,1.39-j*.13,.44]],.008);}
  // Reach-forward arms with cream paws; pivot groups animate independently while walking.
  this.arms=[];
  for(const s of [-1,1]){const arm=new THREE.Group();arm.position.set(s*.37,1.02,.06);this.character.add(arm);capsule(arm,orange,.105,.23,[s*.035,-.18,.16],[s*-.38,0,s*.12]);capsule(arm,gold,.085,.14,[s*.08,-.38,.27],[s*-.2,0,s*.1]);sphere(arm,cream,[s*.08,-.49,.31],[.15,.105,.14]);this.arms.push(arm);}
  // Short, sturdy orange legs with broad cream paws.
  this.legs=[];
  for(const s of [-1,1]){const leg=new THREE.Group();leg.position.set(s*.18,.48,-.025);this.character.add(leg);capsule(leg,orange,.12,.24,[0,-.17,0]);capsule(leg,gold,.105,.16,[0,-.34,.08]);sphere(leg,cream,[0,-.43,.19],[.17,.105,.23]);for(let j=-1;j<=1;j++){const toe=new THREE.Mesh(new THREE.SphereGeometry(.052,12,10),cream);toe.position.set(j*.075,-.43,.365);toe.scale.set(1,.6,1);leg.add(toe);}this.legs.push(leg);}
  // Curled, solid orange tail with a pale tip, animated at the base.
  this.tailGroup=new THREE.Group();this.tailGroup.position.set(0,.72,-.28);this.character.add(this.tailGroup);
  const tailCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(0,0,0),new THREE.Vector3(.18,.03,-.18),new THREE.Vector3(.3,.16,-.38),new THREE.Vector3(.23,.38,-.51),new THREE.Vector3(.02,.45,-.58)]);
  const tail=new THREE.Mesh(new THREE.TubeGeometry(tailCurve,42,.085,12,false),orange);tail.castShadow=true;this.tailGroup.add(tail);
  sphere(this.tailGroup,cream,[.02,.45,-.58],[.065,.065,.07]);
  {const tb=new THREE.Group();tb.position.set(.1,.05,-.1);this.tailGroup.add(tb);for(const s of [-1,1]){const w=new THREE.Mesh(new THREE.ConeGeometry(.06,.1,4,1),new THREE.MeshPhysicalMaterial({color:'#f3e4bf',roughness:.28,metalness:.35}));w.rotation.z=s*Math.PI/2;w.position.x=s*.06;w.scale.set(1,1,.5);tb.add(w);}sphere(tb,this.M.gold,[0,0,0],[.025,.025,.025]);}
 }
 bind(){
  // Zoom state: camera distance behind the character. Wheel and pinch both change it within ZOOM_MIN..ZOOM_MAX.
  const ZOOM_MIN=1.6,ZOOM_MAX=6,ENTRY_ZOOM_DISTANCE=4.2;
  // Entry zoom: start far enough back that both notice boards on the passage walls are visible from the start position.
  this.zoomDistance=ENTRY_ZOOM_DISTANCE;
  this.zoomTo=d=>{this.zoomDistance=THREE.MathUtils.clamp(d,ZOOM_MIN,ZOOM_MAX);};
  // Keyboard: map by physical key (e.code) so WASD/E work regardless of Korean/English IME state; fall back to e.key.
  const keyByCode={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',ArrowUp:'arrowup',ArrowDown:'arrowdown',ArrowLeft:'arrowleft',ArrowRight:'arrowright',Space:' ',ShiftLeft:'shift',ShiftRight:'shift',Escape:'escape'};
  const keyOf=e=>keyByCode[e.code]||(e.key?e.key.toLowerCase():'');
  this.onKeyDown=e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const key=keyOf(e);if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(key))e.preventDefault();if(key==='escape'&&this.helpOpen){this.closeControls();return;}if(key==='escape'&&this.opened)this.closePhoto();if((key==='e'||key===' ')&&!this.opened&&!this.helpOpen){if(this.nearPhoto){e.preventDefault();this.openPhoto(this.nearPhoto);}}this.keys[key]=true;};
  this.onKeyUp=e=>{this.keys[keyOf(e)]=false;};
  this.onBlur=()=>{this.keys={};this.touchVector={x:0,y:0};};window.addEventListener('keydown',this.onKeyDown);window.addEventListener('keyup',this.onKeyUp);window.addEventListener('blur',this.onBlur);
 // Android back button: an open photo/poster owns one history entry, so "back" closes the modal instead of leaving the page.
 this.modalHistory=false;this.ignorePop=false;
 this.onPopState=()=>{if(this.ignorePop){this.ignorePop=false;return;}if(this.opened){this.modalHistory=false;this.closePhoto(true);}};window.addEventListener('popstate',this.onPopState);
  const canvas=this.renderer.domElement;
  document.getElementById('close-controls').addEventListener('click',()=>this.closeControls());
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:0,startX:e.clientX,startY:e.clientY};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!this.drag||this.drag.id!==e.pointerId)return;const dx=e.clientX-this.drag.x,dy=e.clientY-this.drag.y;this.drag.x=e.clientX;this.drag.y=e.clientY;this.drag.moved+=Math.abs(dx)+Math.abs(dy);this.yaw-=dx*.004;this.pitch=THREE.MathUtils.clamp(this.pitch-dy*.003,-.55,.42);});
  canvas.addEventListener('pointerup',e=>{if(!this.drag||this.drag.id!==e.pointerId)return;const d=this.drag;this.drag=null;if(d.moved<14){this.tapPhoto(e.clientX,e.clientY);}});
  canvas.addEventListener('pointercancel',()=>this.drag=null);
  // Web: mouse wheel. Wheel up (deltaY < 0) zooms in by shortening the camera distance; wheel down zooms out.
  canvas.addEventListener('wheel',e=>{if(this.opened||this.helpOpen)return;e.preventDefault();const step=Math.sign(e.deltaY)*Math.min(Math.abs(e.deltaY),100)/100*.35;this.zoomTo(this.zoomDistance+step);},{passive:false});
  // Mobile: pinch. Track up to two touch pointers; spreading the fingers zooms in, pinching them together zooms out.
  // While two fingers are down, one-finger look-around is suspended so the pinch does not also rotate the view.
  const pinchPoints=new Map();let pinchStartDist=0,pinchStartZoom=0;
  const pinchDist=()=>{const [a,b]=[...pinchPoints.values()];return Math.hypot(a.x-b.x,a.y-b.y);};
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;pinchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinchPoints.size===2){pinchStartDist=pinchDist();pinchStartZoom=this.zoomDistance;this.drag=null;}});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||!pinchPoints.has(e.pointerId))return;pinchPoints.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinchPoints.size===2&&pinchStartDist>0){const ratio=pinchDist()/pinchStartDist;this.zoomTo(pinchStartZoom/ratio);}});
  const endPinch=e=>{pinchPoints.delete(e.pointerId);if(pinchPoints.size<2)pinchStartDist=0;};
  canvas.addEventListener('pointerup',endPinch);canvas.addEventListener('pointercancel',endPinch);
  const pad=document.getElementById('mobile-pad'),knob=document.getElementById('joystick-knob');let padId=null;
  const updatePad=e=>{const r=pad.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,dx=e.clientX-cx,dy=e.clientY-cy,len=Math.hypot(dx,dy),max=39,s=Math.min(1,max/(len||1));this.touchVector={x:dx/(max||1)*s,y:dy/(max||1)*s};knob.style.transform=`translate(${dx*s}px,${dy*s}px)`;};
  // Stop the browser's double-tap / double-click zoom and text selection on the joystick (pointer events keep working).
  for(const type of ['touchstart','touchend'])pad.addEventListener(type,e=>e.preventDefault(),{passive:false});
  pad.addEventListener('dblclick',e=>e.preventDefault());
  pad.addEventListener('pointerdown',e=>{padId=e.pointerId;pad.setPointerCapture(padId);updatePad(e);});pad.addEventListener('pointermove',e=>{if(e.pointerId===padId)updatePad(e);});const release=()=>{padId=null;this.touchVector={x:0,y:0};knob.style.transform='';};pad.addEventListener('pointerup',release);pad.addEventListener('pointercancel',release);pad.addEventListener('lostpointercapture',release);
  document.getElementById('near-hint').addEventListener('click',()=>{if(this.nearPhoto&&isTouchUI())this.openPhoto(this.nearPhoto);});
  window.addEventListener('resize',this.onResize=()=>this.resize());
 }
 tapPhoto(clientX,clientY){if(!isTouchUI())return;const rect=this.renderer.domElement.getBoundingClientRect();const pointer=new THREE.Vector2((clientX-rect.left)/rect.width*2-1,-((clientY-rect.top)/rect.height)*2+1),ray=new THREE.Raycaster();ray.setFromCamera(pointer,this.camera);const hits=ray.intersectObjects(this.photoMeshes.map(i=>i.image),false);if(hits.length){const found=this.photoMeshes.find(i=>i.image===hits[0].object);if(found&&this.nearPhoto===found)this.openPhoto(found);}}
 resize(){if(!this.renderer)return;this.camera.aspect=innerWidth/innerHeight;this.camera.fov=cameraFovFor();this.camera.updateProjectionMatrix();const pr=Math.min(devicePixelRatio,this.pixelRatioCap||1.25);this.renderer.setPixelRatio(pr);this.renderer.setSize(innerWidth,innerHeight);if(this.composer){this.composer.setPixelRatio(pr);this.composer.setSize(innerWidth,innerHeight);if(this.bloomPass){const bs=this.quality?.bloomScale??.5;this.bloomPass.setSize(Math.max(2,Math.round(innerWidth*pr*bs)),Math.max(2,Math.round(innerHeight*pr*bs)));}}}
 stairPolar(x,z){const dx=x-STAIR.cx,dz=z-STAIR.cz;let p=Math.atan2(dx,dz);if(p<0)p+=TWO_PI;return {r:Math.hypot(dx,dz),p};}
 // 그 각도의 계단 높이(연속) — 계단이 시작하는 층(base) 기준 높이. 절대 높이는 floorY(base)+stairRad(a).
 stairRad(a){return THREE.MathUtils.clamp((STAIR.a0-a)/Math.PI,0,1)*FLOOR_HEIGHT;}
 cameraFree(x,y,z){if(!hasSecondFloor())return true;const {cz,rIn,rOut,wallT,wallH}=STAIR;
  const hallSide=z<cz; // true = 열린 계단실(z<-18) 쪽
  // 1) 계단실 쪽이면 계단실 외벽(±halfX·zMin) 안쪽이어야 한다.
  if(hallSide&&(z<STAIR_HALL.zMin+.18||Math.abs(x)>STAIR_HALL.halfX-.18))return false;
  // 2) 뒷벽이 없는 열린 경계(z=-18): 위층 바닥 끝선·낮은 골드 난간 높이 띠(floorY(lv)-.25 … +1.1)에서는 계단 출구(열린 구간) 밖으로 넘지 못한다.
  for(let lv=1;lv<=topLevel();lv++){const fy=floorY(lv);if(y>fy-.25&&y<fy+1.1&&Math.abs(z-cz)<.2&&!this.edgeOpenAt(lv,x))return false;}
  // 3) 플레이어와 카메라가 z=-18 경계의 반대쪽이면, 시선(머리↔카메라)이 좌우 날개 벽 안쪽 열린 폭(|x|≤halfX-.2)과 계단 출구로만 지나야 한다.
  const pz=this.player.z,px=this.player.x;
  if((pz<cz)!==hallSide){const py=this.player.y+1.5,t=(cz-pz)/(z-pz);if(!(t>=0&&t<=1))return false;const xc=px+(x-px)*t,yc=py+(y-py)*t;if(Math.abs(xc)>STAIR_HALL.halfX-.2)return false;for(let lv=1;lv<=topLevel();lv++){const fy=floorY(lv);if(yc>fy-.25&&yc<fy+1.1&&!this.edgeOpenAt(lv,xc))return false;}}
  // 4) 계단실 안: 중앙 웰은 자유, 그 밖은 그 각도의 곡면 난간벽 위로 충분히 높아야 한다(로비에는 계단 구조물이 없다).
  if(hallSide){const pol=this.stairPolar(x,z),r=pol.r;if(r<=rIn-wallT-.12)return true;let top=-1e9;for(const f of activeFloors()){if(f.level<topLevel()&&floorY(f.level)<y)top=Math.max(top,floorY(f.level)+this.stairRad(pol.p)+wallH);}return y>=top+.15;}
  return true;}
 // x가 lv층 로비 앞 가장자리(z=-18)의 열린 계단 입구/출구 폭 안인지 — 보행 통과·카메라 가드·난간이 같은 폭을 쓴다.
 edgeOpenAt(lv,x){const {cx,halfW}=REAR_ARCH;return (lv>0&&Math.abs(x-cx)<=halfW)||(lv<topLevel()&&Math.abs(x+cx)<=halfW);}
 updateMovement(dt){if(this.opened||this.helpOpen)return;const k=this.keys,forward=(k.w||k.arrowup?1:0)-(k.s||k.arrowdown?1:0)+(-this.touchVector.y),strafe=(k.d||k.arrowright?1:0)-(k.a||k.arrowleft?1:0)+(this.touchVector.x);let f=forward,r=strafe;const n=Math.hypot(f,r);if(n>1){f/=n;r/=n;}const baseSpeed=Number(content.settings.moveSpeed)||3.4,speed=baseSpeed*(k.shift?1.5:1);const dx=(Math.sin(this.yaw)*f-Math.cos(this.yaw)*r)*speed*dt,dz=(Math.cos(this.yaw)*f+Math.sin(this.yaw)*r)*speed*dt;
  const oldX=this.player.x,oldZ=this.player.z,has2F=hasSecondFloor(),maxLevel=topLevel();
  // Collision at each room threshold: only the broad central doorway is passable.
  // Divider walls: keep the same clearance as the side walls (side inner face x≈5.92 vs. camera clamp x=5.3 ⇒ ≈0.62 m),
  // measured from the wall face to the character's centre, so the body never clips into a divider.
  const WALL_CLEARANCE=.62,WALL_HALF=.13,WALL_BAND=WALL_HALF+WALL_CLEARANCE;
  const dividerBlocked=(x,z)=>{if(Math.abs(x)<=1.72)return false;for(const wallZ of this.dividerZs){if(Math.abs(z-wallZ)<WALL_BAND)return true;}return false;};
  const obstacleHit=(x,z,floor)=>this.obstacles.some(ob=>(ob.floor||'main')===floor&&Math.hypot(x-ob.x,z-ob.z)<ob.radius+.38);
  const slide=(nx,nz,blocked)=>{if(!blocked(nx,nz))return [nx,nz];const canSlideX=!blocked(nx,oldZ),canSlideZ=!blocked(oldX,nz);if(canSlideX)return [nx,oldZ];if(canSlideZ)return [oldX,nz];return [oldX,oldZ];};
  // 반원 계단: 각도(진행률 s)가 곧 위치다. s=0 입구(왼쪽 앞) → s=steps 상단 출구(오른쪽 앞, z=cz 지름선).
  // 상단 출구는 계단 전체 폭(rIn..rOut = 1.8m)이 활짝 열려 z=cz를 앞쪽(+z)으로 넘어가면 위층 로비 바닥으로 곧장 걸어 나간다.
  const toRing=(s,r)=>{const a=stairAngleFor(s),rr=THREE.MathUtils.clamp(r,STAIR.rIn+.34,STAIR.rOut-.31);this.player.x=STAIR.cx+rr*Math.sin(a);this.player.z=STAIR.cz+rr*Math.cos(a);};
  const nx0=oldX+dx,nz0=oldZ+dz;
  if(this.stairS!=null){
   // ---- 반원 계단 위 (stairBase 층 → stairBase+1 층) ----
   const B=this.stairBase||0,pol=this.stairPolar(nx0,nz0);
   if(this.stairS>=STAIR.steps-1.25&&nz0>=STAIR.cz+.02&&Math.abs(nx0-STAIR.cx)<=STAIR.rOut+.2){this.stairS=null;this.player.level=Math.min(B+1,maxLevel);this.player.x=THREE.MathUtils.clamp(nx0,-5.22,5.22);this.player.z=nz0;} // 상단 출구: 전체 폭이 열려 위층 로비로
   else if(this.stairS<=2.5&&nz0>=STAIR.cz-.04){this.stairS=null;this.player.level=B;this.player.x=THREE.MathUtils.clamp(nx0,-5.22,5.22);this.player.z=nz0;} // 하단 입구에서 앞쪽 로비로 걸어 나가면 계단을 벗어난다
   else{
    // 반지름을 계단 폭 안으로 묶고, 반원(±π 이음매)을 가로질러도 현재 진행률에 가장 가까운 후보를 고른다.
    const radius=THREE.MathUtils.clamp(pol.r,STAIR.rIn+.34,STAIR.rOut-.31);
    let best=this.stairS,bestD=1e9;for(const m of [-1,0,1]){const s=(pol.p-STAIR.a0+m*TWO_PI)/STAIR.delta;if(s<-2||s>STAIR.steps+2)continue;const d=Math.abs(s-this.stairS);if(d<bestD){bestD=d;best=s;}}
    this.stairS=THREE.MathUtils.clamp(best,0,STAIR.steps);
    const a=stairAngleFor(this.stairS);this.player.x=STAIR.cx+radius*Math.sin(a);this.player.z=STAIR.cz+radius*Math.cos(a);
   }
  }else{
   // ---- 층 바닥(level): 로비 z=-18…-6 + 전시실 z=-6…42. 모든 층이 같은 +z 배치를 쓴다 ----
   const level=this.player.level,rooms=floorRooms(level),fid=floorsOfId(level),maxZ=(rooms.length-1)*12+5.4,minZ=has2F?-18:-17.5;
   const nextX=THREE.MathUtils.clamp(nx0,-5.22,5.22),nextZ=THREE.MathUtils.clamp(nz0,minZ,maxZ),pol=this.stairPolar(nextX,nextZ);
   // 위층 계단 입구(열린 경계 z=-18 왼쪽, x=-4.2..-2.4): 아래층 로비에서 계단으로 전환.
   const entryUp=has2F&&level<maxLevel&&nextZ<=STAIR.cz+.02&&pol.r<STAIR.rOut+.02&&pol.r>STAIR.rIn-.02&&pol.p>=STAIR.a0-.3&&pol.p<=STAIR.a0+.12;
   // 아래층 계단의 상단 출구(열린 경계 z=-18 오른쪽, x=2.4..4.2): 위층 로비에서 뒤쪽(-z)으로 들어가 내려간다.
   const entryDown=has2F&&level>0&&nextZ<=STAIR.cz+.02&&pol.r<STAIR.rOut+.02&&pol.r>STAIR.rIn-.02&&pol.p>=Math.PI/2-.06&&pol.p<=Math.PI/2+.42;
   if(entryUp){this.stairBase=level;this.stairS=THREE.MathUtils.clamp((pol.p-STAIR.a0)/STAIR.delta,0,STAIR.steps);toRing(this.stairS,pol.r);}
   else if(entryDown){this.stairBase=level-1;this.stairS=THREE.MathUtils.clamp((pol.p-STAIR.a0)/STAIR.delta,0,STAIR.steps);toRing(this.stairS,pol.r);}
   else{
    // 뒷벽 없이 트인 계단실 경계(z=-18): 이 층의 계단 입구/출구(왼쪽=올라가는 입구 / 오른쪽=내려오는 출구) 안에서만 지나간다.
    // 그 밖의 구간(x가 계단 폭 밖)은 가장자리 앞 0.75m(z=-17.25)에서 막아 로비 밖으로 떨어지지 않게 한다. 로비 안에는 계단 구조물이 전혀 없다.
    const archPass=x=>{const half=REAR_ARCH.halfW-.1,cx=REAR_ARCH.cx;return (level<maxLevel&&Math.abs(x+cx)<=half)||(level>0&&Math.abs(x-cx)<=half);};
    const blocked=(x,z)=>{
     if(dividerBlocked(x,z)||obstacleHit(x,z,fid))return true;
     if(!has2F)return false;
     if(z<-17.25)return !archPass(x); // 계단 입구/출구 폭 밖에서는 열린 가장자리 앞에서 막힌다
     return false;
    };
    const [mx,mz]=slide(nextX,nextZ,blocked);this.player.x=mx;this.player.z=mz;
   }
  }
  // 바닥 높이: 계단 위에서는 현재 디딤판 윗면, 평지에서는 층 높이 floorY(level). 부드럽게 따라간다.
  let targetY=floorY(this.player.level);
  if(this.stairS!=null){const B=this.stairBase||0;targetY=Math.min(floorY(B+1),floorY(B)+(Math.floor(Math.min(this.stairS,STAIR.steps-1e-4))+1)*STAIR.rise);}
  this.player.y+=(targetY-this.player.y)*(1-Math.exp(-16*dt));
  // Keep the rendered avatar anchored to the same world position as the camera-follow movement state.
  this.character.position.set(this.player.x,this.player.y,this.player.z);if(this.keyLight){this.keyLight.target.position.set(this.player.x,this.player.y,this.player.z);this.keyLight.position.set(this.player.x-6,this.player.y+13,this.player.z-5);}if(this.rimLight){this.rimLight.target.position.set(this.player.x,this.player.y,this.player.z);this.rimLight.position.set(this.player.x+5,this.player.y+9,this.player.z+7);}
  const moving=Math.abs(this.player.x-oldX)+Math.abs(this.player.z-oldZ)>.003;if(moving){const moveAngle=Math.atan2(dx,dz),stride=k.shift?12:7.5;
  // Turn smoothly toward the walking direction instead of snapping to it.
  const turnDiff=Math.atan2(Math.sin(moveAngle-this.character.rotation.y),Math.cos(moveAngle-this.character.rotation.y));this.character.rotation.y+=turnDiff*(1-Math.exp(-10*dt));
  this.walkTime=(this.walkTime||0)+dt*stride;
  // Softer leg and arm swing, and a sine-based bob (no sharp peaks) so the step reads as a smooth gait.
  this.legs[0].rotation.x=Math.sin(this.walkTime)*.36;this.legs[1].rotation.x=-Math.sin(this.walkTime)*.36;this.arms[0].rotation.x=-Math.sin(this.walkTime)*.3;this.arms[1].rotation.x=Math.sin(this.walkTime)*.3;this.bodyMesh.position.y=.77+(1-Math.cos(this.walkTime*2))*.012;this.tailGroup.rotation.x=Math.sin(this.walkTime*.55)*.16;this.tailGroup.rotation.z=Math.sin(this.walkTime*.8)*.12;if(this.headGroup){this.headGroup.rotation.x=THREE.MathUtils.damp(this.headGroup.rotation.x,0,6,dt);this.headGroup.rotation.z=THREE.MathUtils.damp(this.headGroup.rotation.z,0,6,dt);}}else{this.legs.forEach(l=>l.rotation.x=THREE.MathUtils.damp(l.rotation.x,0,10,dt));this.arms.forEach(a=>a.rotation.x=THREE.MathUtils.damp(a.rotation.x,0,10,dt));const idleT=this.elapsed||0;this.bodyMesh.position.y=THREE.MathUtils.damp(this.bodyMesh.position.y,.77+(this.reducedMotion?0:Math.sin(idleT*1.85)*.007),8,dt);this.tailGroup.rotation.x=THREE.MathUtils.damp(this.tailGroup.rotation.x,0,4,dt);this.tailGroup.rotation.z=THREE.MathUtils.damp(this.tailGroup.rotation.z,0,4,dt);if(this.headGroup){this.headGroup.rotation.x=THREE.MathUtils.damp(this.headGroup.rotation.x,this.reducedMotion?0:Math.sin(idleT*1.85+.6)*.018,4,dt);this.headGroup.rotation.z=THREE.MathUtils.damp(this.headGroup.rotation.z,this.reducedMotion?0:Math.sin(idleT*.85)*.014,4,dt);}}
 }
 findNearPhoto(){let best=null,bestScore=1e9;const location=locationFor(this.player.z,this.player.level);for(const item of this.photoMeshes){
   // A photo only counts while the visitor is in the same mapped room and on the same floor (1F 'main' / 2F 'space2').
   if(item.spaceId&&item.spaceId!==location.spaceId)continue;
   if(item.roomIndex!==undefined&&item.roomIndex!==location.index)continue;
   // For wide frames (span), measure to the nearest point along the wall so walking alongside the whole frame counts.
   const ez=item.span?THREE.MathUtils.clamp(this.player.z,item.position.z-item.span,item.position.z+item.span):item.position.z;
   const dx=item.position.x-this.player.x,dz=ez-this.player.z,dist=Math.hypot(dx,dz);if(dist>2.7)continue;const a=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(a-this.yaw),Math.cos(a-this.yaw)),score=dist+Math.abs(delta)*.55;if(score<bestScore){best=item;bestScore=score;}}return best;}
 updateHint(){const has2F=hasSecondFloor(),onStairs=has2F&&this.stairS!=null,B=this.stairBase||0,level=this.player.level;const found=onStairs?null:this.findNearPhoto();if(found!==this.nearPhoto)this.nearPhoto=found;
  const location=locationFor(this.player.z,level),roomIndex=location.index,room=location.room;const label=document.getElementById('room-label'),inFoyer=!onStairs&&this.player.z>-18&&this.player.z<-6;
  let labelText;
  if(onStairs)labelText=`<strong>STAIRWAY · ${B+2}F</strong>${B+2}층으로 올라가는 반원 계단`;
  else if(inFoyer){const f=activeFloors()[level];labelText=level===0?`<strong>WELCOME</strong>3D 웨딩 포토 갤러리`:`<strong>${escapeHtml(f?.title?.subtitle||`${level+1}F · SPACE 0${level+1}`)}</strong>${escapeHtml(f?.title?.name||'2층 공간')}`;}
  else{const sub=room.subtitle||`ROOM 0${roomIndex+1}`;labelText=`<strong>${escapeHtml(level>0&&!/^[0-9]F/i.test(sub)?`${level+1}F · ${sub}`:sub)}</strong>${escapeHtml(room.name)}`;}
  if(labelText!==this.lastRoomLabel){label.innerHTML=labelText;this.lastRoomLabel=labelText;}
  const hint=document.getElementById('near-hint');const isPoster=found?.kind==='poster';const hintText=found?(isTouchUI()?(isPoster?'가까운 대자보를 터치해 읽기':'가까운 사진을 터치해 감상하기'):(isPoster?'E / SPACE　대자보 읽기':'E / SPACE　사진 보기')):'';if(hintText!==this.lastHintText){hint.textContent=hintText;this.lastHintText=hintText;}hint.classList.toggle('hidden',!found);
  const inFinalRoom=location.inFinal&&!onStairs,finalSpace=inFinalRoom?location.spaceId:null,spaceChanged=finalSpace!==this.activeFinalSpace;
  if(spaceChanged){if(this.creditsStarted)this.stopCredits();this.activeFinalSpace=finalSpace;if(finalSpace)this.startCredits(finalSpace);}
  void setMusicTrack(inFinalRoom?'credits':'main',location.spaceId);document.getElementById('restart-credits').classList.toggle('hidden',!inFinalRoom);document.getElementById('credits-toggle').classList.toggle('hidden',!inFinalRoom||(this.activeCredits()?.showPause===false));
 }
 pushModalHistory(){if(this.modalHistory)return;try{history.pushState({galleryModal:true},'');this.modalHistory=true;}catch(e){}}
 openPhoto(item){if(this.opened)return;if(item.kind==='poster'){this.openPoster(item);return;}this.opened=true;this.pushModalHistory();const p=item.data,originalSrc=displayUrl(p.displayUrl||p.dropboxUrl||p.url||''),src=optimizedPhotoUrl(originalSrc);const root=document.getElementById('modal-root');root.innerHTML=`<div class="photo-modal photo-modal-bar" role="dialog" aria-modal="true" aria-label="사진 감상"><div class="photo-panel"><div class="photo-frame-box">${src?`<img class="photo-image" src="${escapeHtml(src)}" data-fallback-src="${escapeHtml(originalSrc)}" alt="${escapeHtml(p.alt||p.title||'전시 사진')}" onerror="if(!this.dataset.fallbackTried&&this.dataset.fallbackSrc){this.dataset.fallbackTried='1';this.src=this.dataset.fallbackSrc}else{this.style.display='none';this.nextElementSibling.classList.remove('hidden')}">`:''}<div class="photo-image-fallback${src?' hidden':''}">사진을 준비하고 있어요</div></div><h2 class="photo-title">${escapeHtml(p.title||'사진을 준비하고 있어요')}</h2><p class="photo-caption">${escapeHtml(p.caption||'관리자에서 사진과 이야기를 추가할 수 있습니다.')}</p></div><button type="button" class="photo-close-circle" aria-label="사진 닫기">닫기</button></div>`;
 // Match the modal to each photo's own shape: landscape gets a wide frame, portrait a tall one, square a balanced one.
 // Zoom only the photo: wheel over the image or two-finger pinch changes its scale (1x–4x); drag pans while zoomed.
 const img0=root.querySelector('.photo-image');if(img0)attachPhotoZoom(img0);
 const img=root.querySelector('.photo-image'),panel=root.querySelector('.photo-panel');const applyShape=()=>{const w=img.naturalWidth,h=img.naturalHeight;if(!w||!h)return;const ratio=w/h;panel.classList.toggle('photo-landscape',ratio>1.2);panel.classList.toggle('photo-portrait',ratio<0.83);panel.classList.toggle('photo-square',ratio>=0.83&&ratio<=1.2);panel.style.setProperty('--photo-ratio',ratio.toFixed(4));};if(img){if(img.complete)applyShape();else img.addEventListener('load',applyShape);}
 root.querySelector('.photo-close-circle').onclick=()=>this.closePhoto();root.querySelector('.photo-modal').onclick=e=>{if(e.target.classList.contains('photo-modal'))this.closePhoto();};}
 // Notice-board reader: same open/close path as photos (E / SPACE, tap, Esc, backdrop click).
 openPoster(item){if(this.opened)return;this.opened=true;this.pushModalHistory();const p=item.data,root=document.getElementById('modal-root');root.innerHTML=`<div class="photo-modal poster-modal" role="dialog" aria-modal="true" aria-label="대자보 읽기"><div class="poster-panel"><button class="photo-close" aria-label="닫기">×</button><p class="poster-kicker">NOTICE BOARD</p><h2 class="poster-title">${escapeHtml(p.title||'대자보')}</h2><div class="poster-rule" aria-hidden="true"></div><div class="poster-body">${escapeHtml(p.body||'내용을 준비하고 있어요')}</div></div></div>`;root.querySelector('.photo-close').onclick=()=>this.closePhoto();root.querySelector('.photo-modal').onclick=e=>{if(e.target.classList.contains('photo-modal'))this.closePhoto();};}
 closePhoto(fromBack){
  this.opened=false;document.getElementById('modal-root').innerHTML='';
  // Closed by X / backdrop / Esc: drop the history entry we added, ignoring the popstate it fires.
  if(this.modalHistory&&!fromBack){this.modalHistory=false;this.ignorePop=true;setTimeout(()=>{this.ignorePop=false;},800);try{history.back();}catch(e){this.ignorePop=false;}}
  else this.modalHistory=false;
 }
 closeControls(){this.helpOpen=false;document.getElementById('controls-modal')?.remove();showJoystickToast();
  // Auto-play the admin music once the controls guide closes. Closing is a user tap/click, so browsers allow playback.
  // If the user already turned sound off (soundOn stays false after a manual pause), the toggle still works from the HUD.
  if(!musicStartedOnce){musicStartedOnce=true;void playBackgroundMusic();}}
 startCredits(spaceId=this.creditSpaceId){this.useCreditsSpace(spaceId);this.creditsStarted=true;this.creditsActive=true;this.creditsPaused=false;this.creditsEnded=false;this.creditOffset=0;this.creditFrameTimer=0;this.prepareCreditLayout();this.paintCredits();const toggle=document.getElementById('credits-toggle');if(toggle)toggle.textContent='일시정지';document.fonts?.ready.then(()=>{if(this.creditsStarted)this.paintCredits();});}
 stopCredits(){this.creditsStarted=false;this.creditsActive=false;this.creditsPaused=false;const display=this.creditDisplays[this.creditSpaceId];if(display){display.offset=this.creditOffset;display.ended=this.creditsEnded;}const toggle=document.getElementById('credits-toggle');if(toggle)toggle.textContent='일시정지';}
 toggleCreditsPause(){if(!this.creditsStarted)return;this.creditsPaused=!this.creditsPaused;const toggle=document.getElementById('credits-toggle');if(toggle)toggle.textContent=this.creditsPaused?'계속 재생':'일시정지';}
 restartCredits(){const spaceId=this.activeFinalSpace||this.creditSpaceId;const lv=spaceId==='space2'?1:0,finalZ=roomZ(spaceId,floorRooms(lv).length-1);if(this.player.level!==lv||this.stairS!=null||this.player.z<finalZ-5.5){this.player.x=0;this.player.z=finalZ;this.player.level=lv;this.player.y=floorY(lv);this.stairS=null;this.stairBase=lv;}this.startCredits(spaceId);}
 drawCreditsFrame(dt){if(this.creditsPaused||this.creditsEnded)return;this.creditFrameTimer+=dt;if(this.creditFrameTimer<1/24)return;const elapsed=this.creditFrameTimer;this.creditFrameTimer=0;this.creditOffset+=elapsed*(Number(this.activeCredits().speed)||22)*1.8;const display=this.creditDisplays[this.creditSpaceId];if(display)display.offset=this.creditOffset;this.paintCredits();}
 loop(){this.animateId=requestAnimationFrame(()=>this.loop());const dt=Math.min(this.clock.getDelta(),.04);if(!document.hidden){this.updateMovement(dt);this.updateHint();if(this.creditsStarted)this.drawCreditsFrame(dt);const target=new THREE.Vector3(this.player.x,(Number(content.settings.cameraHeight)||1.45)+this.player.y,this.player.z);const forward=new THREE.Vector3(Math.sin(this.yaw),0,Math.cos(this.yaw));const desired=target.clone().addScaledVector(forward,-(this.zoomDistance||Number(content.settings.cameraDistance)||3.8));desired.y+=(isTouchUI()?1.7:1.25)+Math.sin(this.pitch)*2;
  // Keep the camera inside the gallery shell so walls never end up between the lens and the character.
  // Side walls sit at x=±5.6, the entrance wall at z=-12 and the far wall at z=rooms*12-6.
  // 모든 층에서 뒤쪽 벽(z=-18) 앞부터 그 층 전시관 끝벽(z=rooms*12-6)까지로 제한한다. 높이도 현재 층 높이(player.y)를 기준으로 잡는다.
  // 카메라가 계단실 외벽·위층 가장자리 난간·계단 곡면 난간을 뚫지 않게: 로비(z≥-17.55)와 열린 계단실(z<-18) 사이는 좌우 날개 벽 안쪽 열린 폭으로만 오간다.
  const inHall=hasSecondFloor()&&this.player.z<STAIR.cz-.02;
  const rooms=floorRooms(this.player.level),maxCameraZ=rooms.length*12-6.8;
  const minCameraZ=inHall?STAIR_HALL.zMin+.35:(hasSecondFloor()?STAIR.cz+.45:-17.5);
  desired.x=THREE.MathUtils.clamp(desired.x,-5.3,5.3);desired.z=THREE.MathUtils.clamp(desired.z,minCameraZ,maxCameraZ);desired.y=THREE.MathUtils.clamp(desired.y,this.player.y+.9,this.player.y+ROOM_H-.4);
  if(inHall)desired.y=Math.min(desired.y,floorY(topLevel())+STAIR_HALL.topClear+.2); // 최상부 유리 볼트 아래로
  // 계단실 안에서 계단 곡면 난간벽·외벽 또는 위층 난간 높이 띠에 막히면 캐릭터 쪽으로 당기고, 그래도 막히면 중앙 웰에서 바라본다.
  if(hasSecondFloor()&&!this.cameraFree(desired.x,desired.y,desired.z)){const camDist=this.zoomDistance||Number(content.settings.cameraDistance)||3.8;let free=false;
   for(let k=.92;k>=.14;k-=.06){const px=THREE.MathUtils.clamp(target.x-forward.x*camDist*k,-5.3,5.3),pz=THREE.MathUtils.clamp(target.z-forward.z*camDist*k,minCameraZ,maxCameraZ);if(this.cameraFree(px,desired.y,pz)){desired.x=px;desired.z=pz;free=true;break;}}
   if(!free){if(inHall){desired.x=0;desired.z=Math.max(minCameraZ,STAIR.cz-1.55);}else desired.z=Math.max(desired.z,STAIR.cz+.45);}}
  this.camera.position.lerp(desired,1-Math.exp(-6*dt));const look=target.clone().add(new THREE.Vector3(Math.sin(this.yaw)*5,Math.sin(this.pitch)*4,Math.cos(this.yaw)*5));this.camera.lookAt(look);this.elapsed=(this.elapsed||0)+dt;if(this.ambient)this.ambient.update(dt,this.elapsed,this.player.z);if(!this.reducedMotion)animateObjetGlow(this.elapsed);this.updateGlow(dt,this.elapsed);this.updateLightPool();this.updateCharacterFx(dt,this.elapsed);if(this.composer){try{this.composer.render(dt);}catch(err){console.warn('[post] composer failed; reverting to plain render',err);this.composer=null;this.bloomPass=null;this.renderer.setRenderTarget(null);this.renderer.render(this.scene,this.camera);}}else this.renderer.render(this.scene,this.camera);}}
 dispose(){cancelAnimationFrame(this.animateId);window.removeEventListener('keydown',this.onKeyDown);window.removeEventListener('keyup',this.onKeyUp);window.removeEventListener('blur',this.onBlur);window.removeEventListener('resize',this.onResize);this.composer?.dispose?.();this.ambient?.dispose?.();this.renderer.dispose();this.photoMeshes.forEach(p=>{p.image.material.map?.dispose();});}
}

// Admin dashboard: content changes are public and intentionally unlocked for this first prototype.
let adminDraft=null,adminTab='overview';
function renderAdmin(){adminDraft=clone(content);adminTab='overview';drawAdmin();}
function drawAdmin(){
 const d=adminDraft,roomOptions=d.rooms.map(r=>`<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join('');
 app.innerHTML=`<section class="admin-shell"><header class="admin-header"><div class="admin-brand">OUR STORY, IN FRAMES<small>EXHIBITION DASHBOARD</small></div><div class="admin-header-actions"><a href="${SITE_BASE}" class="small-btn" style="text-decoration:none">공개 전시 보기 ↗</a><button class="small-btn" id="admin-logout" type="button">토큰 변경 / 로그아웃</button></div></header><main class="admin-main"><p class="eyebrow">WELCOME TO THE STUDIO</p><h1 class="admin-title">전시관을 준비해요</h1><p class="admin-lead">사진과 문구를 편집하고 저장하면 깃허브의 content.json에 커밋되며, 약 1~2분 후 공개 관람 페이지에 반영됩니다. Dropbox 사진은 공개 공유 링크를 사용해 주세요.</p><div class="warning-banner"><b>보안 안내</b>　관리자 편집은 GitHub Fine-grained Personal Access Token으로 보호됩니다. 토큰은 이 브라우저에만 저장되며 사이트·저장소에는 기록되지 않습니다. 저장할 때마다 깃허브 content.json이 새 커밋으로 갱신됩니다.</div><div class="stats"><div class="stat-card"><strong>${d.rooms.length+(d.secondSpace?.enabled?d.secondSpace.rooms.length:0)}</strong><span>전시 공간</span></div><div class="stat-card"><strong>${d.photos.length+(d.secondSpace?.photos.length||0)}</strong><span>등록 사진</span></div><div class="stat-card"><strong>${d.photos.filter(p=>p.published!==false).length+(d.secondSpace?.photos||[]).filter(p=>p.published!==false).length}</strong><span>게시 중인 사진</span></div></div><nav class="admin-nav" aria-label="관리자 메뉴"><div class="admin-nav-standalone"><button class="admin-tab ${adminTab==='overview'?'active':''}" data-tab="overview">기본 설정</button></div><section class="admin-nav-group" aria-label="1층 공간 메뉴"><span class="admin-nav-group-label">1층 공간 · 1F</span><div class="admin-nav-group-tabs">${d.rooms.map((r,i)=>{const id=`room:${r.id}`,label=i===d.rooms.length-1?'FINAL ROOM':`ROOM 0${i+1}`;return `<button class="admin-tab ${adminTab===id?'active':''}" data-tab="${id}">${label}</button>`;}).join('')}<button class="admin-tab ${adminTab==='credits'?'active':''}" data-tab="credits">메시지룸 · 엔딩 크레디트</button></div></section>${d.secondSpace?`<section class="admin-nav-group" aria-label="2층 공간 메뉴"><span class="admin-nav-group-label">2층 공간 · 2F · 1층 바로 위 복층${d.secondSpace.enabled===false?' (꺼짐)':''}</span><div class="admin-nav-group-tabs"><button class="admin-tab ${adminTab==='space2-overview'?'active':''}" data-tab="space2-overview">공간 설정</button>${d.secondSpace.enabled!==false?`<button class="admin-tab ${adminTab==='space2-posters'?'active':''}" data-tab="space2-posters">대자보 설정</button>${d.secondSpace.rooms.map((r,i)=>{const id=`space2-room:${r.id}`,label=i===d.secondSpace.rooms.length-1?'FINAL ROOM':`ROOM 0${i+1}`;return `<button class="admin-tab ${adminTab===id?'active':''}" data-tab="${id}">${label}</button>`;}).join('')}<button class="admin-tab ${adminTab==='space2-credits'?'active':''}" data-tab="space2-credits">메시지룸 · 엔딩 크레디트</button>`:''}</div></section>`:''}<div class="admin-nav-standalone"><button class="admin-tab ${adminTab==='posters'?'active':''}" data-tab="posters">입구 관리</button></div></nav><div id="admin-content">${renderAdminPanel(d,roomOptions)}</div><div class="admin-actions"><span class="status-note" id="save-status">저장 시 깃허브 content.json에 커밋됩니다 (반영까지 약 1~2분).</span><button class="soft-btn" id="discard-changes">변경 취소</button><button class="primary-btn" id="save-changes">변경 저장</button></div></main></section>`;
 app.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{adminTab=b.dataset.tab;drawAdmin();});bindAdmin();
}
function renderAdminPanel(d,roomOptions){
 if(adminTab==='space2-posters')return renderPosterAdmin(d,true);
 if(adminTab==='space2-credits')return renderCreditsAdmin(d,true);
 if(adminTab==='credits')return renderCreditsAdmin(d,false);
 if(adminTab==='posters')return `<div class="entrance-admin"><nav class="admin-subnav" aria-label="입구 관리 하위 메뉴"><a href="#admin-poster-section">대자보 설정</a><a href="#admin-frame-section">액자 설정</a></nav>${renderPosterAdmin(d,false)}${renderEntranceFrameAdmin(d)}</div>`;
 if(adminTab==='overview')return `<section class="admin-card"><h2>전시 기본 정보</h2><div class="form-grid">${field('전시 제목','settings.title',d.settings.title)}${field('인트로 영문 타이틀','settings.introTitle',d.settings.introTitle)}${field('모바일 청첩장 URL (인트로 버튼 링크)','settings.introLinkUrl',d.settings.introLinkUrl||'','url')}${field('신랑 이름','settings.groom',d.settings.groom)}${field('신부 이름','settings.bride',d.settings.bride)}${field('예식 일시','settings.date',d.settings.date)}${field('예식 장소','settings.venue',d.settings.venue)}<div class="field full"><label>인트로 소개 문구</label><textarea data-path="settings.introCopy">${escapeHtml(d.settings.introCopy)}</textarea></div></div><div class="cover-admin-field"><div class="field"><label for="cover-photo-url">인트로 우측 액자 대표 사진 URL</label><input id="cover-photo-url" data-path="settings.coverPhotoUrl" type="url" value="${escapeHtml(d.settings.coverPhotoUrl||'')}" placeholder="https://www.dropbox.com/... 또는 공개 이미지 URL"><small>이미지가 공개 접근 가능한 직접 이미지 URL이어야 합니다. Dropbox 공유 링크는 미리보기에서 확인할 수 있습니다.</small></div><div class="admin-cover-preview"><img id="admin-cover-preview" class="${d.settings.coverPhotoUrl?'':'hidden'}" src="${escapeHtml(displayUrl(d.settings.coverPhotoUrl||''))}" alt="대표 사진 미리보기" onerror="this.classList.add('hidden');document.getElementById('admin-cover-placeholder').classList.remove('hidden')"><span id="admin-cover-placeholder" class="${d.settings.coverPhotoUrl?'hidden':''}">대표 사진 미리보기</span></div></div><section class="og-settings" aria-labelledby="og-settings-title"><h3 id="og-settings-title">미리보기(OG) 설정</h3><p class="admin-lead">메신저 공유 미리보기에 사용할 이미지와 문구입니다. 이미지 URL은 로그인 없이 접근 가능한 절대 URL을 권장합니다.</p><div class="form-grid">${field('OG 이미지 URL','settings.ogImageUrl',d.settings.ogImageUrl||'','url')}${field('OG 제목','settings.ogTitle',d.settings.ogTitle||d.settings.title)}<div class="field full"><label for="og-description">OG 설명글</label><textarea id="og-description" data-path="settings.ogDescription" maxlength="300" placeholder="공유 링크에 표시할 짧은 설명">${escapeHtml(d.settings.ogDescription||'')}</textarea><small>비워 두면 인트로 소개 문구를 사용합니다.</small></div></div><p class="admin-lead">카카오톡·텔레그램 같은 메신저 봇은 JavaScript를 실행하지 않고 index.html에 적힌 OG 태그만 읽습니다. 이 칸의 값은 브라우저에서 열 때만 적용되므로, 공유 미리보기를 바꾸려면 index.html의 og:title, og:description, og:image 값도 함께 수정해야 합니다.</p></section><h3>캐릭터와 카메라</h3><div class="form-grid">${field('이동 속도 (m/s)','settings.moveSpeed',d.settings.moveSpeed,'number')}${field('카메라 높이','settings.cameraHeight',d.settings.cameraHeight,'number')}${field('카메라 거리','settings.cameraDistance',d.settings.cameraDistance,'number')}${field('캐릭터 크기','settings.characterScale',d.settings.characterScale,'number')}</div><p class="admin-lead" style="margin:8px 0 0">기본 캐릭터는 Three.js 도형으로 만든 오리지널 3D 모델입니다. 카메라/이동 값은 공개 관람 화면에 적용됩니다.</p></section><section class="admin-card"><h2>배경 음악</h2><p class="admin-lead">공개적으로 재생 가능한 직접 음원 파일 URL을 설정하세요. MP3, OGG, WAV 등을 권장합니다. Dropbox 공유 링크는 파일 직접 접근 링크로 변환해 사용합니다.</p><div class="form-grid">${field('외부 음원 파일 URL','settings.musicUrl',d.settings.musicUrl||'','url')}<div class="field"><label for="music-volume">음량 (0~1)</label><input id="music-volume" type="range" min="0" max="1" step="0.05" data-path="settings.musicVolume" value="${Number(d.settings.musicVolume?? 0.28)}"><small>현재 음량: <span id="music-volume-value">${Math.round(Number(d.settings.musicVolume?? 0.28)*100)}%</span></small></div></div><p class="admin-lead" style="margin-bottom:0">방문자는 입장 버튼을 누르는 순간 재생을 시도합니다. 브라우저가 소리 자동 재생을 막으면 방문자가 소리 켜기를 한 번 눌러야 합니다. 저장하려면 content.json 쓰기 권한이 있는 GitHub 토큰이 필요합니다.</p></section><section class="admin-card"><h2>공개 페이지 미리보기</h2><p class="admin-lead">현재 저장된 전시를 새 탭에서 확인하세요. 콘텐츠 수정 후 저장하면 공개 페이지에서 다시 불러옵니다.</p><a href="${SITE_BASE}" class="small-btn" style="display:inline-block;text-decoration:none">전시관 열기 ↗</a></section>`;
 if(adminTab==='space2-overview')return `<section class="admin-card"><p class="eyebrow">2F · SPACE 02</p><h2>2층 공간 설정 · 1층 바로 위 수직 복층</h2><p class="admin-lead">1층 로비 뒤쪽(z=-18)의 뒷벽을 없앤 탁 트인 오픈 계단실의 반원 계단(180° 곡면 난간벽)을 올라가 도착하는 2층 전시관입니다. 1층 로비 왼쪽 계단 입구(x=-4.2..-2.4)로 들어가 반원 계단을 돌아 2층 로비 오른쪽 출구(x=2.4..4.2)로 올라서면, 2층 바닥 끝선에는 낮은 골드 난간이 둘러져 있고 계단실 후면 벽 중앙에는 웰컴 사인이 걸려 있습니다. 2층은 1층과 같은 방향(+z)으로 1층 바로 위에 겹쳐 쌓인 수직 복층이라, 계단 상단에서 2F 입구 아치(2F · SPACE 02)를 지나면 1층과 똑같은 자리(ROOM 01~04 · FINAL ROOM)에 2층 전시실이 펼쳐집니다. 방 이름과 사진·대자보·크레디트는 아래 각 탭에서 1층 공간과 별도로 설정합니다. 앞으로 3·4층을 더 올릴 수 있는 층 모듈(층고 ${FLOOR_HEIGHT}m) 구조이며, 지금은 1·2층만 표시합니다.</p><div class="form-grid">${field('공간 표시명','secondSpace.title',d.secondSpace.title||'2층 공간')}<div class="field full"><label>공간 구성</label><p class="admin-lead" style="margin:0">${d.secondSpace.rooms.length}개 공간 · 1층 로비 왼쪽 계단 입구(뒷벽 없는 오픈 계단실 z=-18) → 반원 계단 → 2층 로비 오른쪽 출구(낮은 골드 난간) → 2F 입구 아치(z=-6) → 1층 바로 위·같은 +z 방향의 전시실 4개 · 1층과 같은 크기·액자 배치 구조(층고 ${FLOOR_HEIGHT}m 모듈, 향후 3·4층 확장 대비)</p></div><div class="field full"><label><input type="checkbox" data-path="secondSpace.enabled" ${d.secondSpace.enabled!==false?'checked':''}> 2층 공간 표시 (반원 계단 · 2층 전시관)</label><small>끄면 뒤쪽(z<-18)의 반원 계단·계단실과 2층 전시관이 모두 숨겨지고, 1층 로비가 유리 볼트 천장을 그대로 쓴 단층 갤러리(아치 없는 웰컴 사인 벽 포함)로 돌아갑니다. 저장해야 공개 화면에 반영됩니다.</small></div></div></section>`;
 const selectedTwinRoom=adminTab.startsWith('space2-room:')?d.secondSpace.rooms.find(r=>r.id===adminTab.slice('space2-room:'.length)):null;
 if(selectedTwinRoom)return renderRoomAdminPanel(d,selectedTwinRoom,d.secondSpace.rooms.indexOf(selectedTwinRoom),true);
 const selectedRoom=adminTab.startsWith('room:')?d.rooms.find(r=>r.id===adminTab.slice(5)):null;
 if(selectedRoom){const roomIndex=d.rooms.indexOf(selectedRoom),isFinalRoom=roomIndex===d.rooms.length-1,roomPhotos=d.photos.filter(p=>p.roomId===selectedRoom.id).sort((a,b)=>(a.order||0)-(b.order||0));return `<section class="admin-card"><p class="eyebrow">${isFinalRoom?'FINAL ROOM':`ROOM 0${roomIndex+1}`}</p><h2>${escapeHtml(selectedRoom.name)}</h2><p class="admin-lead">${escapeHtml(selectedRoom.description||'이 공간의 전시 정보와 사진을 관리합니다.')}</p><div class="form-grid">${field('공간 이름',`room.${selectedRoom.id}.name`,selectedRoom.name)}${field('영문 부제',`room.${selectedRoom.id}.subtitle`,selectedRoom.subtitle)}<div class="field full"><label>공간 소개 문구</label><textarea data-path="room.${selectedRoom.id}.description">${escapeHtml(selectedRoom.description||'')}</textarea></div></div><div class="row-between" style="margin:18px 0"><h3 style="margin:0">이 공간의 사진 · ${roomPhotos.length}장</h3><button class="small-btn" id="add-photo">＋ 사진 추가</button></div><p class="admin-lead">Dropbox 공유 링크를 추가하고 사진 제목, 캡션, 표시 순서를 관리합니다. ${isFinalRoom?'FINAL ROOM 좌우 벽에 각 4장, ROOM 03과 맞닿은 가벽 뒷면 좌우 날개에 각 1장까지 배치할 수 있습니다.':'좌우 벽은 1~4번 칸(1번 = 입구 쪽)을 골라 정확한 위치에 배치하거나 자동 배치할 수 있고, 가벽은 앞·뒷면 좌우 칸에 배치할 수 있습니다.'}</p><div class="photo-editor"><h3 style="margin-top:0">Dropbox 링크 일괄 등록</h3><div class="field"><label>줄마다 URL 하나씩 입력</label><textarea id="bulk-urls" placeholder="https://www.dropbox.com/s/.../photo.jpg?dl=0"></textarea></div><div class="row-between"><small style="color:#847a6e">공개 공유 링크만 로드됩니다. 저장 전 이미지 로딩 상태를 확인하세요.</small><button class="small-btn" id="bulk-add">현재 공간에 추가</button></div></div>${roomPhotos.length?roomPhotos.map((p,i)=>photoEditor(p,i,isFinalRoom,roomIndex===0)).join(''):'<p class="admin-lead">이 공간에는 아직 등록된 사진이 없습니다. URL을 입력해 사진을 추가해 주세요.</p>'}</section>`;}
 return `<section class="admin-card"><h2>전시 공간 설정</h2><p class="admin-lead">왼쪽 메뉴에서 설정할 공간을 선택해 주세요.</p></section>`;
}
function renderCreditsAdmin(d,isTwin=false){
 const credits=isTwin?d.secondSpace.credits:d.credits,scope=isTwin?'space2':'main',musicPath=isTwin?'secondSpace.creditsMusicUrl':'settings.creditsMusicUrl',musicUrl=isTwin?d.secondSpace.creditsMusicUrl:d.settings.creditsMusicUrl;
 return `<section class="admin-card"><p class="eyebrow">${isTwin?'2F · FINAL ROOM':'1F · FINAL ROOM'}</p><h2>${isTwin?'2층 공간 · 마지막 메시지룸 · 엔딩 크레디트':'1층 공간 · 마지막 메시지룸 · 엔딩 크레디트'}</h2><p class="admin-lead">이 설정은 ${isTwin?'2층 공간':'1층 공간'}의 FINAL ROOM에만 적용됩니다. 크레디트 블록은 아래에서 위로 자동 재생되며, 줄바꿈은 보존됩니다.</p><div class="form-grid">${field('메시지 화면 제목',`${scope==='space2'?'secondSpace.credits':'credits'}.title`,credits.title)}${field('재생 속도 (px/s)',`${scope==='space2'?'secondSpace.credits':'credits'}.speed`,credits.speed,'number')}${field('FINAL ROOM 배경 음악 URL (비우면 기본 음악 유지)',musicPath,musicUrl||'','url')}<div class="field full"><label><input type="checkbox" data-path="${scope==='space2'?'secondSpace.credits':'credits'}.showPause" ${credits.showPause!==false?'checked':''}> 관람 화면에 일시정지 / 재생 버튼 표시</label></div></div><h3>크레디트 문구 순서</h3>${credits.blocks.map((b,i)=>`<div class="block-editor"><div><label style="font-size:11px;color:#786e61">블록 ${i+1}</label><textarea data-credit-scope="${scope}" data-credit-text="${i}" style="width:100%;padding:11px;border:1px solid #ded7cb;border-radius:5px;background:#fffefa;margin-top:6px">${escapeHtml(b.text)}</textarea><div style="display:flex;gap:9px;margin-top:7px"><label style="font-size:10px">글자 크기 <input type="number" min="10" max="36" data-credit-scope="${scope}" data-credit-size="${i}" value="${Number(b.size)||15}" style="width:58px;padding:5px;border:1px solid #ddd"></label><label style="font-size:10px">아래 여백 <input type="number" min="8" max="120" data-credit-scope="${scope}" data-credit-space="${i}" value="${Number(b.space)||44}" style="width:58px;padding:5px;border:1px solid #ddd"></label></div></div><div class="photo-admin-actions"><button class="small-btn" data-credit-scope="${scope}" data-credit-up="${i}" aria-label="위로">↑</button><button class="small-btn" data-credit-scope="${scope}" data-credit-down="${i}" aria-label="아래로">↓</button><button class="small-btn danger" data-credit-scope="${scope}" data-credit-delete="${i}">삭제</button></div></div>`).join('')}<button class="small-btn" id="add-credit" data-credit-scope="${scope}">＋ 문구 블록 추가</button><div class="credits-preview"><h3>미리보기</h3><div style="height:190px;overflow:hidden;background:#272119;color:#f7ead4;text-align:center;padding:22px;font:14px/2 var(--serif);white-space:pre-line">${credits.blocks.map(b=>escapeHtml(b.text)).join('\n\n')}</div></div></section>`;
}
function renderRoomAdminPanel(d,room,roomIndex,isTwin=false){
 const photos=isTwin?d.secondSpace.photos:d.photos,roomPhotos=photos.filter(p=>p.roomId===room.id).sort((a,b)=>(a.order||0)-(b.order||0)),isFinalRoom=roomIndex===d.rooms.length-1,path=isTwin?`space2room.${room.id}`:`room.${room.id}`,badge=isTwin?'2층 공간 · ':'';
 return `<section class="admin-card"><p class="eyebrow">${badge}${isFinalRoom?'FINAL ROOM':`ROOM 0${roomIndex+1}`}</p><h2>${escapeHtml(room.name)}</h2><p class="admin-lead">${escapeHtml(room.description||'이 공간의 전시 정보와 사진을 관리합니다.')}</p><div class="form-grid">${field('공간 이름',`${path}.name`,room.name)}${field('영문 부제',`${path}.subtitle`,room.subtitle)}<div class="field full"><label>공간 소개 문구</label><textarea data-path="${escapeHtml(path)}.description">${escapeHtml(room.description||'')}</textarea></div></div><div class="row-between" style="margin:18px 0"><h3 style="margin:0">이 공간의 사진 · ${roomPhotos.length}장</h3><button class="small-btn" id="add-photo">＋ 사진 추가</button></div><p class="admin-lead">Dropbox 공개 링크를 등록하고 액자 칸을 선택하세요. 좌우 벽은 1~4번, 가벽은 앞·뒷면 좌우 칸으로 관리합니다. 사진 데이터는 1층 공간과 분리 저장됩니다.</p><div class="photo-editor"><h3 style="margin-top:0">Dropbox 링크 일괄 등록</h3><div class="field"><label>줄마다 URL 하나씩 입력</label><textarea id="bulk-urls" placeholder="https://www.dropbox.com/s/.../photo.jpg?dl=0"></textarea></div><div class="row-between"><small style="color:#847a6e">공개 공유 링크만 로드됩니다. 저장 전 이미지 로딩 상태를 확인하세요.</small><button class="small-btn" id="bulk-add">현재 공간에 추가</button></div></div>${roomPhotos.length?roomPhotos.map((p,i)=>photoEditor(p,i,isFinalRoom,roomIndex===0)).join(''):'<p class="admin-lead">이 공간에는 아직 등록된 사진이 없습니다. URL을 입력해 사진을 추가해 주세요.</p>'}</section>`;
}
// 대자보 편집: one card per room and side; saved through the same content payload as the rest of the exhibition.
function renderPosterAdmin(d,isTwin=false){
 const posters=isTwin?d.secondSpace.posters:d.posters,cards=posters.map(p=>{const sideLabel=p.side<0?'왼쪽 통로 벽':'오른쪽 통로 벽',heading=isTwin?`2F 포털 입구 · ${sideLabel}`:`ROOM 01 입구 · ${sideLabel}`;return `<article class="photo-editor"><div class="photo-editor-top"><b>${heading}</b><label style="font-size:11px"><input type="checkbox" data-poster-published="${escapeHtml(p.id)}" ${p.published!==false?'checked':''}> 게시</label></div><div class="form-grid"><div class="field full"><label>대자보 제목</label><input data-poster-title="${escapeHtml(p.id)}" value="${escapeHtml(p.title||'')}" placeholder="예: 우리의 이야기"></div><div class="field full"><label>본문</label><textarea data-poster-body="${escapeHtml(p.id)}" placeholder="줄바꿈은 그대로 보존됩니다. 비워 두면 '준비 중'으로 표시됩니다.">${escapeHtml(p.body||'')}</textarea></div></div></article>`;}).join('');
 const description=isTwin?'2층 전시관 입구(2F · SPACE 02 아치) 좌우 가벽에 걸리는 대자보입니다. 반원 계단을 올라 2층 로비에 도착하면 정면으로 보이며, 1층 로비 대자보와 별도로 저장됩니다.':'WELCOME 홀에서 ROOM 01로 이어지는 입구 통로 좌우 벽에 걸리는 대자보입니다.';
 return `<section class="admin-card" id="${isTwin?'admin-space2-poster-section':'admin-poster-section'}"><h2>${isTwin?'2층 공간 · 대자보 설정':'대자보 설정'}</h2><p class="admin-lead">${description} 가까이 다가가 E 또는 SPACE(모바일은 터치)를 누르면 전체 내용을 읽을 수 있습니다.</p>${cards}</section>`;
}
// 액자 설정: two large 16:9 frames on the entrance hall side walls. Each takes a direct image URL.
function renderEntranceFrameAdmin(d){
 const cards=d.entranceFrames.map(f=>{const sideLabel=f.side<0?'왼쪽 벽면':'오른쪽 벽면',src=displayUrl(f.imageUrl||'');return `<article class="photo-editor"><div class="photo-editor-top"><b>입구 홀 · ${sideLabel} 액자</b><label style="font-size:11px"><input type="checkbox" data-frame-published="${escapeHtml(f.id)}" ${f.published!==false?'checked':''}> 게시</label></div><div class="form-grid"><div class="field full"><label>이미지 URL (16:9 권장)</label><input type="url" data-frame-url="${escapeHtml(f.id)}" value="${escapeHtml(f.imageUrl||'')}" placeholder="https://www.dropbox.com/... 또는 공개 이미지 URL"><small data-frame-status="${escapeHtml(f.id)}" style="color:#857b6e">${f.imageUrl?'이미지 확인 중…':'URL을 입력하면 액자에 사진이 걸립니다. 비워 두면 기본 안내 이미지가 표시됩니다.'}</small></div><div class="field"><label>액자 제목</label><input data-frame-title="${escapeHtml(f.id)}" value="${escapeHtml(f.title||'')}" placeholder="예: 우리의 시작"></div><div class="field"><label>캡션</label><input data-frame-caption="${escapeHtml(f.id)}" value="${escapeHtml(f.caption||'')}" placeholder="짧은 설명"></div></div><div class="admin-cover-preview" style="aspect-ratio:16/9;max-width:420px;margin-top:10px"><img data-frame-preview="${escapeHtml(f.id)}" class="${src?'':'hidden'}" src="${escapeHtml(src)}" alt="${sideLabel} 액자 미리보기" style="width:100%;height:100%;object-fit:cover"><span class="${src?'hidden':''}">16:9 미리보기</span></div></article>`;}).join('');
 return `<section class="admin-card" id="admin-frame-section"><h2>액자 설정</h2><p class="admin-lead">WELCOME 홀(캐릭터가 처음 서 있는 방)의 좌우 벽면에 걸리는 큰 액자입니다. 16:9 비율의 이미지를 넣으면 가장 자연스럽게 보입니다. 저장 후 관람 페이지를 새로고침하면 반영됩니다.</p>${cards}</section>`;
}
function field(label,path,value,type='text'){return `<div class="field"><label>${escapeHtml(label)}</label><input data-path="${escapeHtml(path)}" type="${type}" value="${escapeHtml(value)}" ${type==='number'?'step="0.1"':''}></div>`;}
// Wall spot options for the photo editor.
// Side walls: left/right wall 1~4 (1 = entrance side, i.e. smallest z). Partitions: front/back, left/right wing.
// 'auto-*' keeps the old behaviour: the photo fills the next free spot of that wall type.
function wallSpotOptions(isFinalRoom,isFirstRoom=false){
 const auto=[{value:'auto-side',label:'자동 배치 · 좌우 전시 벽'}];
 const sideSpots=[];
 for(const side of [-1,1])for(let n=0;n<4;n++)sideSpots.push({value:`${side<0?'left':'right'}-${n}`,label:`${side<0?'왼쪽':'오른쪽'} 전시 벽 ${n+1}번${n===0?' (입구 쪽)':''}`});
 if(isFinalRoom)return [...auto,{value:'auto-back',label:'자동 배치 · 가벽 뒷면'},...sideSpots,{value:'back-left',label:'가벽 뒷면 · 왼쪽 날개'},{value:'back-right',label:'가벽 뒷면 · 오른쪽 날개'}];
 return [...auto,{value:'auto-front',label:'자동 배치 · 가벽 앞면'},{value:'auto-back',label:'자동 배치 · 가벽 뒷면'},...sideSpots,{value:'front-left',label:'가벽 앞면 · 왼쪽 날개'},{value:'front-right',label:'가벽 앞면 · 오른쪽 날개'},{value:'back-left',label:'가벽 뒷면 · 왼쪽 날개'},{value:'back-right',label:'가벽 뒷면 · 오른쪽 날개'}];
}
// Current photo -> option value (pinned spot when side and slot are valid, otherwise auto).
function wallValueOf(p,isFinalRoom){
 const wall=p.wall==='partition'?'partition-front':(p.wall||'side');
 const side=Number(p.side),slot=Number(p.slot);
 if(side!==-1&&side!==1)return wall==='partition-back'?'auto-back':(wall==='partition-front'&&!isFinalRoom?'auto-front':'auto-side');
 if(isFinalRoom&&wall==='partition-back'&&slot===0)return `back-${side<0?'right':'left'}`;
 if(isFinalRoom||wall==='side'){return (slot>=0&&slot<4)?`${side<0?'right':'left'}-${slot}`:'auto-side';}
 return `${wall==='partition-back'?'back':'front'}-${side<0?'right':'left'}`;
}
// Option value -> photo fields. Auto clears side/slot so the photo is placed by list order.
function applyWallValue(p,value){
 const near=String(value).match(/^(left|right)-([0-3])$/),part=String(value).match(/^(front|back)-(left|right)$/);
 if(near){p.wall='side';p.side=near[1]==='right'?-1:1;p.slot=Number(near[2]);return;}
 if(part){p.wall=part[1]==='front'?'partition-front':'partition-back';p.side=part[2]==='right'?-1:1;p.slot=0;return;}
 p.wall=value==='auto-front'?'partition-front':value==='auto-back'?'partition-back':'side';
 delete p.side;delete p.slot;
}
// Visual picker for the wall spot: a simplified plan of the room (left wall | partition front / back | right wall).
// Each spot is a clickable button; the chosen value is stored in a hidden input read by the existing data-photo-wall handler.
function wallPicker(photoId,current,isFinalRoom,isFirstRoom){
 const btn=(value,label,cls='')=>`<button type="button" class="spot ${cls} ${value===current?'is-selected':''}" data-spot-value="${value}" aria-pressed="${value===current}">${label}</button>`;
 // Side is the character's view when entering ROOM (facing +z): side -1 (x<0) is the right hand, side +1 (x>0) the left.
 const wallCol=(side)=>`<div class="spot-col"><span class="spot-title">${side<0?'오른쪽 벽':'왼쪽 벽'}</span><div class="spot-stack">${[4,3,2,1].map(n=>btn(`${side<0?'right':'left'}-${n-1}`,`${n}번`,'spot-wall')).join('')}</div></div>`;
 const partition=isFinalRoom?`<div class="spot-col spot-partition"><span class="spot-title">가벽 뒷면</span><div class="spot-stack">${btn('back-left','왼쪽 날개','spot-part')}${btn('back-right','오른쪽 날개','spot-part')}</div></div>`:`<div class="spot-col spot-partition"><span class="spot-title">가벽</span><div class="spot-stack">${btn('front-left','앞면 · 왼쪽 날개','spot-part')}${btn('front-right','앞면 · 오른쪽 날개','spot-part')}${btn('back-left','뒷면 · 왼쪽 날개','spot-part')}${btn('back-right','뒷면 · 오른쪽 날개','spot-part')}</div></div>`;
 return `<div class="wall-picker" data-wall-picker="${escapeHtml(photoId)}"><div class="spot-auto"><button type="button" class="spot spot-auto-btn ${current==='auto-side'?'is-selected':''}" data-spot-value="auto-side" aria-pressed="${current==='auto-side'}">자동 배치 · 좌우 벽</button>${isFinalRoom?`<button type="button" class="spot spot-auto-btn ${current==='auto-back'?'is-selected':''}" data-spot-value="auto-back" aria-pressed="${current==='auto-back'}">자동 배치 · 가벽 뒷면</button>`:`<button type="button" class="spot spot-auto-btn ${current==='auto-front'?'is-selected':''}" data-spot-value="auto-front" aria-pressed="${current==='auto-front'}">자동 배치 · 가벽 앞면</button><button type="button" class="spot spot-auto-btn ${current==='auto-back'?'is-selected':''}" data-spot-value="auto-back" aria-pressed="${current==='auto-back'}">자동 배치 · 가벽 뒷면</button>`}</div><div class="room-plan">${wallCol(1)}${partition}${wallCol(-1)}</div><p class="wall-picker-hint">캐릭터가 방에 들어가 앞(ROOM 안쪽)을 바라본 기준입니다. 벽 번호는 입구 쪽(1번)부터 안쪽으로 셉니다.</p></div>`;
}
function photoEditor(p,i,isFinalRoom=false,isFirstRoom=false){const src=p.displayUrl||p.dropboxUrl||p.url||'',current=wallValueOf(p,isFinalRoom);return `<article class="photo-editor" data-photo-card="${escapeHtml(p.id)}"><div class="photo-editor-top"><b>사진 ${i+1}</b><label style="font-size:11px"><input type="checkbox" data-photo-published="${escapeHtml(p.id)}" ${p.published!==false?'checked':''}> 게시</label></div><div class="photo-thumb-row"><div class="photo-thumb" data-photo-thumb-box="${escapeHtml(p.id)}">${src?`<img src="${escapeHtml(displayUrl(src))}" alt="${escapeHtml(p.title||`사진 ${i+1}`)}" loading="lazy" data-photo-thumb="${escapeHtml(p.id)}" onerror="this.parentNode.classList.add('is-broken');this.remove();">`:''}<span class="photo-thumb-empty">${src?'미리보기 없음':'URL을 입력하면 섬네일이 표시됩니다'}</span></div><div class="photo-thumb-meta"><div class="field"><label>사진 제목</label><input data-photo-title="${escapeHtml(p.id)}" value="${escapeHtml(p.title||'')}"></div><div class="field"><label>캡션 <span class="field-hint">한 줄 문장</span></label><input class="caption-input" data-photo-caption="${escapeHtml(p.id)}" value="${escapeHtml(p.caption||'')}" maxlength="80" placeholder="예: 처음 함께 걸었던 봄날의 골목"></div></div></div><div class="form-grid"><div class="field full"><label>액자 위치 <span class="field-hint">칸을 눌러 선택</span></label>${wallPicker(p.id,current,isFinalRoom,isFirstRoom)}<input type="hidden" data-photo-wall="${escapeHtml(p.id)}" value="${escapeHtml(current)}"></div><div class="field"><label>Dropbox 공유 URL</label><input data-photo-url="${escapeHtml(p.id)}" value="${escapeHtml(src)}" placeholder="https://www.dropbox.com/..." type="url"></div></div><div class="row-between"><small data-image-status="${escapeHtml(p.id)}" style="color:#857b6e">URL 입력 후 미리보기로 이미지 연결을 확인하세요.</small><div class="photo-admin-actions"><button class="small-btn" data-photo-up="${escapeHtml(p.id)}">↑</button><button class="small-btn" data-photo-down="${escapeHtml(p.id)}">↓</button><button class="small-btn danger" data-photo-delete="${escapeHtml(p.id)}">삭제</button></div></div></article>`;}
function setPath(object,path,value){const parts=path.split('.');let cur=object;for(let i=0;i<parts.length-1;i++){if(parts[i]==='room'){const id=parts[i+1];const room=object.rooms.find(r=>r.id===id);if(!room)return;cur=room;parts.splice(i,2);i=-1;continue;}cur=cur[parts[i]];}const key=parts.at(-1);cur[key]=value;}
function activeAdminPhotos(){return adminTab.startsWith('space2-room:')?adminDraft.secondSpace.photos:adminDraft.photos;}
function activeAdminPosters(){return adminTab==='space2-posters'?adminDraft.secondSpace.posters:adminDraft.posters;}
function activeAdminCredits(scope=adminTab==='space2-credits'?'space2':'main'){return scope==='space2'?adminDraft.secondSpace.credits:adminDraft.credits;}
function activeAdminRoomId(){return adminTab.startsWith('space2-room:')?adminTab.slice('space2-room:'.length):adminTab.startsWith('room:')?adminTab.slice(5):adminDraft.rooms[0]?.id;}
function bindAdmin(){
 app.querySelectorAll('[data-path]').forEach(el=>{const apply=()=>{const path=el.dataset.path;let val=el.type==='checkbox'?el.checked:['number','range'].includes(el.type)?Number(el.value):el.value;if(path.startsWith('room.')){const [,id,...rest]=path.split('.');const room=adminDraft.rooms.find(r=>r.id===id);if(room)room[rest.join('.')]=val;}else if(path.startsWith('space2room.')){const [,id,...rest]=path.split('.');const room=adminDraft.secondSpace.rooms.find(r=>r.id===id);if(room)room[rest.join('.')]=val;}else setPath(adminDraft,path,val);};el.addEventListener('input',()=>{apply();if(el.id==='music-volume'){const output=document.getElementById('music-volume-value');if(output)output.textContent=`${Math.round(Number(el.value)*100)}%`;}if(el.id==='cover-photo-url'){const img=document.getElementById('admin-cover-preview'),placeholder=document.getElementById('admin-cover-placeholder');if(el.value){img.src=displayUrl(el.value);img.classList.remove('hidden');placeholder.classList.add('hidden');img.onload=()=>{img.classList.remove('hidden');placeholder.classList.add('hidden');};img.onerror=()=>{img.classList.add('hidden');placeholder.classList.remove('hidden');};}else{img.classList.add('hidden');placeholder.classList.remove('hidden');}}});el.addEventListener('change',apply);});
 app.querySelectorAll('[data-path="secondSpace.enabled"]').forEach(el=>el.addEventListener('change',()=>{drawAdmin();}));
 app.querySelectorAll('[data-room-published]').forEach(el=>el.onchange=()=>{const r=adminDraft.rooms.find(r=>r.id===el.dataset.roomPublished);if(r)r.published=el.checked;});
 app.querySelectorAll('[data-wall-picker]').forEach(picker=>{const photoId=picker.dataset.wallPicker;picker.querySelectorAll('[data-spot-value]').forEach(btn=>btn.onclick=()=>{const p=activeAdminPhotos().find(p=>p.id===photoId);if(!p)return;applyWallValue(p,btn.dataset.spotValue);picker.querySelectorAll('[data-spot-value]').forEach(b=>{const on=b===btn;b.classList.toggle('is-selected',on);b.setAttribute('aria-pressed',String(on));});});});
 for(const [attr,key] of [['data-photo-url','url'],['data-photo-title','title'],['data-photo-caption','caption']])app.querySelectorAll(`[${attr}]`).forEach(el=>el.addEventListener('input',()=>{const p=activeAdminPhotos().find(p=>p.id===el.getAttribute(attr));if(p){p[key]=el.value;if(key==='url'){p.displayUrl=displayUrl(el.value);const status=app.querySelector(`[data-image-status="${CSS.escape(p.id)}"]`);if(status){status.textContent='이미지 확인 중…';const img=new Image();img.onload=()=>status.textContent='이미지 로딩 성공';img.onerror=()=>status.textContent='이미지 로딩 실패 · 링크 공개 권한과 직접 이미지 URL을 확인해 주세요';img.src=displayUrl(el.value);}
  // Refresh this photo's thumbnail as the URL changes (the URL itself is passed through displayUrl first).
  const box=app.querySelector(`[data-photo-thumb-box="${CSS.escape(p.id)}"]`);if(box){const src=displayUrl(el.value);box.classList.remove('is-broken');box.innerHTML=src?`<img src="${escapeHtml(src)}" alt="" loading="lazy" onerror="this.parentNode.classList.add('is-broken');this.remove();"><span class="photo-thumb-empty hidden">미리보기 없음</span>`:'<span class="photo-thumb-empty">URL을 입력하면 섬네일이 표시됩니다</span>';}}}}));
 app.querySelectorAll('[data-photo-published]').forEach(el=>el.onchange=()=>{const p=activeAdminPhotos().find(p=>p.id===el.dataset.photoPublished);if(p)p.published=el.checked;});
 app.querySelectorAll('[data-photo-delete]').forEach(el=>el.onclick=()=>{const photos=activeAdminPhotos(),index=photos.findIndex(p=>p.id===el.dataset.photoDelete);if(index>=0)photos.splice(index,1);drawAdmin();});
 app.querySelectorAll('[data-photo-up],[data-photo-down]').forEach(el=>el.onclick=()=>{const photos=activeAdminPhotos(),id=el.dataset.photoUp||el.dataset.photoDown,p=photos.find(p=>p.id===id);if(!p)return;const roomPhotos=photos.filter(x=>x.roomId===p.roomId).sort((a,b)=>(a.order||0)-(b.order||0)),i=roomPhotos.indexOf(p),j=i+(el.hasAttribute('data-photo-up')?-1:1);if(j<0||j>=roomPhotos.length)return;[roomPhotos[i].order,roomPhotos[j].order]=[roomPhotos[j].order??i,roomPhotos[i].order??j];photos.forEach(x=>{if(x.roomId===p.roomId)x.order=roomPhotos.indexOf(x);});drawAdmin();});
 app.querySelectorAll('[data-poster-title]').forEach(el=>el.oninput=()=>{const p=activeAdminPosters().find(x=>x.id===el.dataset.posterTitle);if(p)p.title=el.value;});
 app.querySelectorAll('[data-poster-body]').forEach(el=>el.oninput=()=>{const p=activeAdminPosters().find(x=>x.id===el.dataset.posterBody);if(p)p.body=el.value;});
 app.querySelectorAll('[data-frame-url]').forEach(el=>el.addEventListener('input',()=>{const f=adminDraft.entranceFrames.find(x=>x.id===el.dataset.frameUrl);if(!f)return;f.imageUrl=el.value;const img=app.querySelector(`[data-frame-preview="${CSS.escape(f.id)}"]`),status=app.querySelector(`[data-frame-status="${CSS.escape(f.id)}"]`),label=img?.parentElement.querySelector('span');const raw=el.value.trim();if(!raw){img?.classList.add('hidden');label?.classList.remove('hidden');if(status)status.textContent='URL을 입력하면 액자에 사진이 걸립니다. 비워 두면 기본 안내 이미지가 표시됩니다.';return;}if(status)status.textContent='이미지 확인 중…';if(img){img.onload=()=>{img.classList.remove('hidden');label?.classList.add('hidden');if(status)status.textContent='이미지 로딩 성공';};img.onerror=()=>{img.classList.add('hidden');label?.classList.remove('hidden');if(status)status.textContent='이미지 로딩 실패 · 링크 공개 권한과 직접 이미지 URL을 확인해 주세요';};img.src=displayUrl(raw);}}));
 app.querySelectorAll('[data-frame-title]').forEach(el=>el.oninput=()=>{const f=adminDraft.entranceFrames.find(x=>x.id===el.dataset.frameTitle);if(f)f.title=el.value;});
 app.querySelectorAll('[data-frame-caption]').forEach(el=>el.oninput=()=>{const f=adminDraft.entranceFrames.find(x=>x.id===el.dataset.frameCaption);if(f)f.caption=el.value;});
 app.querySelectorAll('[data-frame-published]').forEach(el=>el.onchange=()=>{const f=adminDraft.entranceFrames.find(x=>x.id===el.dataset.framePublished);if(f)f.published=el.checked;});
 app.querySelectorAll('[data-poster-published]').forEach(el=>el.onchange=()=>{const p=activeAdminPosters().find(x=>x.id===el.dataset.posterPublished);if(p)p.published=el.checked;});
 app.querySelectorAll('[data-credit-text]').forEach(el=>el.oninput=()=>{const blocks=activeAdminCredits(el.dataset.creditScope).blocks,index=Number(el.dataset.creditText);if(blocks[index])blocks[index].text=el.value;});
 app.querySelectorAll('[data-credit-size]').forEach(el=>el.oninput=()=>{const blocks=activeAdminCredits(el.dataset.creditScope).blocks,index=Number(el.dataset.creditSize);if(blocks[index])blocks[index].size=Number(el.value);});
 app.querySelectorAll('[data-credit-space]').forEach(el=>el.oninput=()=>{const blocks=activeAdminCredits(el.dataset.creditScope).blocks,index=Number(el.dataset.creditSpace);if(blocks[index])blocks[index].space=Number(el.value);});
 app.querySelectorAll('[data-credit-delete]').forEach(el=>el.onclick=()=>{activeAdminCredits(el.dataset.creditScope).blocks.splice(Number(el.dataset.creditDelete),1);drawAdmin();});
 app.querySelectorAll('[data-credit-up],[data-credit-down]').forEach(el=>el.onclick=()=>{const blocks=activeAdminCredits(el.dataset.creditScope).blocks,i=Number(el.dataset.creditUp??el.dataset.creditDown),j=i+(el.hasAttribute('data-credit-up')?-1:1);if(j<0||j>=blocks.length)return;[blocks[i],blocks[j]]=[blocks[j],blocks[i]];drawAdmin();});
 document.getElementById('add-credit')?.addEventListener('click',event=>{activeAdminCredits(event.currentTarget.dataset.creditScope).blocks.push({text:'새로운 메시지를 입력해 주세요.',size:15,space:44});drawAdmin();});
 document.getElementById('add-photo')?.addEventListener('click',()=>{const photos=activeAdminPhotos(),roomId=activeAdminRoomId();photos.push({id:crypto.randomUUID(),roomId,wall:'side',title:'',caption:'',alt:'',url:'',displayUrl:'',order:photos.filter(p=>p.roomId===roomId).length,published:true});drawAdmin();});
 document.getElementById('bulk-add')?.addEventListener('click',()=>{const area=document.getElementById('bulk-urls'),urls=area.value.split(/\n+/).map(x=>x.trim()).filter(Boolean),photos=activeAdminPhotos(),roomId=activeAdminRoomId();urls.forEach(url=>photos.push({id:crypto.randomUUID(),roomId,wall:'side',title:'',caption:'',alt:'',url,displayUrl:displayUrl(url),order:photos.filter(p=>p.roomId===roomId).length,published:true}));drawAdmin();toast(`${urls.length}개 링크를 추가했습니다.`);});

 document.getElementById('save-changes').onclick=async()=>{const button=document.getElementById('save-changes'),status=document.getElementById('save-status');button.disabled=true;button.textContent='저장 중…';const result=await saveContent(adminDraft);button.disabled=false;button.textContent='변경 저장';if(result.shared){status.textContent='깃허브에 저장 완료 · 약 1~2분 후 공개 페이지에 반영됩니다.';toast('깃허브에 저장했습니다. 약 1~2분 후 반영됩니다.');}else{status.textContent=`이 기기에만 저장됨 · ${result.message||'깃허브에 저장하지 못했습니다.'}`;toast(result.message||'이 기기에만 임시 저장했습니다.');}adminDraft=clone(content);applyOpenGraphSettings();};
 document.getElementById('discard-changes').onclick=()=>{adminDraft=clone(content);drawAdmin();};
 document.getElementById('admin-logout')?.addEventListener('click',()=>{clearStoredToken();location.reload();});
}

// iOS Safari ignores touch-action for pinch, so the intro and controls screens also block gesture zoom in JS.
// The museum view itself is not affected; its pinch zoom uses pointer events.
(function blockZoomOnOverlays(){
 const locked=()=>!!(document.querySelector('.intro')||document.getElementById('controls-modal'));
 let lastEnd=0;
 document.addEventListener('gesturestart',e=>{if(locked())e.preventDefault();},{passive:false});
 document.addEventListener('gesturechange',e=>{if(locked())e.preventDefault();},{passive:false});
 document.addEventListener('touchstart',e=>{if(locked()&&e.touches.length>1)e.preventDefault();},{passive:false});
 document.addEventListener('touchmove',e=>{if(locked()&&e.touches.length>1)e.preventDefault();},{passive:false});
 // Double-tap: a second tap that ends within 300 ms of the previous one is cancelled on these screens.
 document.addEventListener('touchend',e=>{const now=Date.now();if(locked()&&now-lastEnd<300&&e.changedTouches.length===1){e.preventDefault();}lastEnd=now;},{passive:false});
})();
// /admin/ gate: verifies a GitHub Fine-grained Personal Access Token that can read content.json.
// The token stays in this browser only (sessionStorage by default, localStorage when "이 기기에서 토큰 기억하기" is checked).
function requireAdminToken(){
 return new Promise(resolve=>{
  app.innerHTML=`<section class="admin-gate" aria-label="관리자 인증"><form class="admin-gate-card" id="admin-gate-form" autocomplete="off" novalidate><span class="admin-gate-kicker">PRIVATE STUDIO</span><h1>관리자 입장</h1><p>전시관 콘텐츠를 저장하려면 이 저장소의 <b>content.json</b>에 쓰기 권한이 있는 GitHub 토큰이 필요합니다.</p><div class="admin-gate-help">GitHub <b>Settings → Developer settings → Fine-grained personal access tokens</b>에서 새 토큰을 만들고, Repository access에 <code>paxkor2000/3Dwedding-gallery</code>, Permissions의 <b>Contents</b>를 <code>Read and write</code>로 설정하세요.</div><label for="admin-gate-token">GitHub Fine-grained Token</label><input id="admin-gate-token" name="token" class="admin-gate-token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…" aria-describedby="admin-gate-message"><label class="admin-gate-check" for="admin-gate-remember"><input id="admin-gate-remember" type="checkbox"> 이 기기에서 토큰 기억하기</label><p class="admin-gate-message" id="admin-gate-message" role="status" aria-live="polite"></p><button class="primary-btn" id="admin-gate-submit" type="submit">토큰 확인 후 입장</button><small>토큰은 이 브라우저에만 저장되며 사이트나 저장소에는 기록되지 않습니다. 체크하지 않으면 이 탭을 닫을 때 지워집니다.</small></form></section>`;
  const form=document.getElementById('admin-gate-form'),input=document.getElementById('admin-gate-token'),remember=document.getElementById('admin-gate-remember'),message=document.getElementById('admin-gate-message'),button=document.getElementById('admin-gate-submit');
  let busy=false;
  const finish=async(token,fromStored)=>{
   busy=true;button.disabled=true;input.disabled=true;remember.disabled=true;button.textContent='확인 중…';
   const result=await verifyGithubToken(token);
   busy=false;button.disabled=false;input.disabled=false;remember.disabled=false;button.textContent='토큰 확인 후 입장';
   if(result.ok){
    if(fromStored)githubToken=token;else storeToken(token,remember.checked);
    message.classList.add('is-ok');message.textContent='토큰을 확인했습니다. 관리자 화면을 불러옵니다…';resolve(true);return;
   }
   message.classList.remove('is-ok');message.textContent=result.message;
   if(['auth','forbidden','notfound','readonly'].includes(result.code)){clearStoredToken();input.value='';}
   input.focus();
  };
  form.addEventListener('submit',event=>{
   event.preventDefault();if(busy)return;
   const token=input.value.trim();
   if(!token){message.textContent='토큰을 입력해 주세요.';input.focus();return;}
   message.classList.remove('is-ok');message.textContent='GitHub에서 토큰과 content.json 접근 권한을 확인하는 중입니다…';
   void finish(token,false);
  });
  const stored=readStoredToken();
  if(stored){input.value=stored;message.textContent='이 브라우저에 저장된 토큰을 확인하는 중입니다…';void finish(stored,true);}
  else input.focus();
 });
}
(async function boot(){
 if(ADMIN_ROUTE&&!await requireAdminToken())return;
 await loadContent();
 applyOpenGraphSettings();
 if(ADMIN_ROUTE)renderAdmin();else if(new URLSearchParams(location.search).get('museum')==='1'){startMuseum();if(world){const q=new URLSearchParams(location.search);if(q.has('z')){world.player.z=Number(q.get('z'));world.player.x=Number(q.get('x')||0);world.yaw=Number(q.get('yaw')||0);const lv=THREE.MathUtils.clamp(Number(q.get('level')||0)||0,0,topLevel());world.player.level=lv;world.player.y=floorY(lv);world.camera.position.set(world.player.x,3+world.player.y,world.player.z-4);}if(q.has('stair')){world.stairBase=THREE.MathUtils.clamp(Number(q.get('stairBase')||0)||0,0,Math.max(0,topLevel()-1));world.stairS=THREE.MathUtils.clamp(Number(q.get('stair'))||0,0,STAIR.steps);{const sa=STAIR.a0+world.stairS*STAIR.delta,sr=(STAIR.rIn+STAIR.rOut)/2;world.player.x=STAIR.cx+sr*Math.sin(sa);world.player.z=STAIR.cz+sr*Math.cos(sa);}world.player.y=Math.min(floorY(world.stairBase+1),floorY(world.stairBase)+(Math.floor(world.stairS)+1)*STAIR.rise);world.camera.position.set(world.player.x,world.player.y+3,world.player.z+2);}setTimeout(()=>world.closeControls(),500);}}else renderIntro();
})();
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&location.pathname.endsWith('/admin'))return;});
