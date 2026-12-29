# 모두가 행복한 결혼식 — 3D Wedding Photo Gallery

최태범과 이영아의 시간을 담은 3D 인터랙티브 웨딩 전시관입니다. 빌드가 필요 없는 정적 HTML/CSS/JavaScript와 Three.js(CDN import map)로 동작하며, GitHub Pages로 배포됩니다.

## 주소

- 공개 전시관: https://paxkor2000.github.io/3Dwedding-gallery/
- 관리자 편집기: https://paxkor2000.github.io/3Dwedding-gallery/admin/
- 데이터 파일: `content.json` (저장소 루트, 공개)
- 저장소: https://github.com/paxkor2000/3Dwedding-gallery

## 구성

| 경로 | 설명 |
| --- | --- |
| `index.html` | 공개 관람 페이지 (인트로 → 3D 갤러리) |
| `admin/index.html` | 관리자 편집기 (GitHub 토큰 인증) |
| `js/main.js` | 앱 전체 로직 (인트로, 3D 월드, 관리자 편집, 콘텐츠 로드/저장) |
| `js/gallery-*.js` | Three.js 전시관 건축(`gallery-arch.js`: 층 모듈·반원 계단·오픈 계단실·골드 난간·천장·아치 포털)·액자·오브제·캐릭터·대자보 |
| `css/style.css`, `css/intro.css`, `css/admin-gate.css` | 스타일 |
| `content.json` | 전시 설정·방·사진·대자보·입구 액자·크레디트 (관리자 저장 대상) |
| `.nojekyll` | GitHub Pages에서 Jekyll 필터링 없이 정적 파일 그대로 배포 |

## 콘텐츠 저장 방식 (GitHub Contents API)

- 공개 페이지는 `${사이트}/content.json?ts=…`를 캐시 무효화해 불러옵니다. 파일을 못 읽으면 브라우저 `localStorage` → `DEFAULT_CONTENT` 순서로 대체합니다.
- 관리자 페이지(`/admin/`)는 GitHub **Fine-grained Personal Access Token**을 확인한 뒤:
  - 불러오기: `GET https://api.github.com/repos/paxkor2000/3Dwedding-gallery/contents/content.json` — GitHub Pages 재빌드(보통 30초~2분)를 기다리지 않고 방금 커밋한 상태를 바로 보여 주고 `sha`를 확보합니다.
  - 저장하기: `PUT` 같은 주소로 `content.json`을 UTF-8 base64 인코딩해 커밋합니다 (`main` 브랜치, 최신 `sha`, 409 충돌 시 sha를 다시 받아 한 번 재시도). 성공하면 "깃허브에 저장 완료 · 약 1~2분 후 공개 페이지에 반영됩니다"라고 표시하고, 토큰이 없거나 실패하면 localStorage에만 저장하고 그 사실을 그대로 알려 줍니다.
- 관리자 상단의 **토큰 변경 / 로그아웃** 버튼으로 저장된 토큰을 언제든 지울 수 있습니다.

## 관리자용 GitHub Fine-grained 토큰 만들기

1. GitHub에 `paxkor2000` 계정으로 로그인한 뒤 https://github.com/settings/personal-access-tokens/new 를 엽니다. (또는 Settings → Developer settings → Personal access tokens → Fine-grained tokens → **Generate new token**)
2. **Token name**: 예) `3Dwedding-gallery-admin`
3. **Expiration**: 원하는 만료 기간(예: 90일 또는 1년)
4. **Repository access**: `Only select repositories` → **`paxkor2000/3Dwedding-gallery`** 선택
5. **Permissions → Repository permissions**: **Contents**를 `Access: Read and write`로 설정 (Metadata는 자동으로 Read-only가 됩니다)
6. **Generate token** → `github_pat_…`로 시작하는 토큰을 복사
7. `https://paxkor2000.github.io/3Dwedding-gallery/admin/` 에 붙여넣고 **토큰 확인 후 입장**
   - "이 기기에서 토큰 기억하기"를 체크하면 `localStorage`, 체크하지 않으면 탭을 닫을 때 지워지는 `sessionStorage`에만 보관됩니다.

> 토큰은 이 브라우저에만 저장되며 소스 코드, `content.json`, 저장소 어디에도 기록되지 않습니다. 만료되면 관리자 화면에서 새 토큰을 입력하거나 **토큰 변경 / 로그아웃** 후 다시 로그인하세요.

## 공개 관람 페이지 주요 기능

- 인트로 화면(대표 사진 액자, 제목·소개 문구·커플 정보, 모바일 청첩장 링크) → "3D 갤러리 입장" → 조작 안내 → 3D 전시관
- 1층 공간(1F): 로비 + ROOM 01~03 + FINAL ROOM(메시지룸·엔딩 크레디트), 입구 홀 대자보·16:9 액자, 웰컴 사인(2층 모드에서는 오픈 계단실 후면 벽, 단층 모드에서는 뒷벽). 2층 바닥이 덮으므로 1층 천장은 따뜻한 실내 갤러리 천장(발광 천장 패널·측면 코브 조명·보)이다
- 2층 공간(2F·`secondSpace`): 1층과 **같은 +z 방향·같은 평면**으로 1층 바로 위에 겹쳐 쌓인 수직 복층. 1·2층 로비(z=-18…-6)는 계단 구조물 없이 비어 있고, **뒷벽(z=-18)을 완전히 없앤 오픈 계단실 아트리움**으로 열려 있다(로비 폭 x=±6과 계단실 폭 ±4.6의 차이인 좌우 ±4.6…±6.0 구간만 층별 날개 벽으로 막고 아치 몰딩·기둥 없음). 1층 로비 왼쪽 계단 입구(x=-4.2..-2.4)로 들어가 계단실(z<-18)의 반원 계단(180°, 가운데 기둥 없이 반원형으로 트인 중앙 공간 + 안쪽·바깥쪽 곡면 난간벽, 대리석 디딤판·골드 노징·골드 코핑, 최상부 유리 볼트 채광)을 돌아 2층 로비 오른쪽 출구(x=2.4..4.2)로 올라선다. 2층 바닥 끝선(z=-18)에는 출구를 비워 둔 **낮은 브러시드 앤틱 골드 난간**(핸드레일 + 수직 난간살 + 포스트, 높이 0.98m)이 둘러져 있고, 웰컴 사인은 계단실 후면 벽(z=-22.6) 중앙·반원 계단 웰 위 높이에 걸려 있다 → 2F 입구 아치(`2F · SPACE 02`, z=-6) → 1층과 같은 자리(ROOM 01 z=0 ~ 마지막 방 z=36, 끝벽 z=42)에 2층 전시관. 3층 이상을 올리면 중간 층 가장자리에는 왼쪽 입구(위층으로 오르는 계단)와 오른쪽 출구(아래층에서 올라온 계단)가 나란히 열리고, 난간은 그 두 곳만 비워 둔 채 둘러진다
- **층 모듈(`FLOOR_HEIGHT = 6.4`, `floorY(level) = level × 6.4`)**: 모든 층이 같은 +z 좌표계(로비 z=-18…-6, ROOM i 중심 z=i×12, 끝벽 z=42)를 공유한다. 최상층(현재 2층)만 유리 볼트 채광을 두고, 아래 층은 위층 바닥이 덮으므로 따뜻한 실내 천장(`CEIL_H = 6.06`)을 자동으로 쓴다. 반원 계단은 `STAIR.cz = -18`(로비 뒷선)을 지름선으로 삼아 그 바깥 오픈 계단실(`STAIR_HALL`)에서 한 층에 하나씩 오르고, 열린 경계의 계단 통행 폭(`REAR_ARCH`)과 낮은 골드 난간(`RAILING`)도 층마다 같은 자리로 반복된다. 3·4층은 `main.js`의 `activeFloors()` 배열에 항목을 하나 더하면 천장·계단·난간·조명·충돌·카메라가 그대로 따라간다(현재는 1·2층만 활성화)
- PC: WASD/방향키 이동, Shift 1.5배속, 마우스 드래그 시선, E/SPACE 사진·대자보 보기, 휠 확대 (이동 중 발바닥 반짝임·꽃잎·먼지 등 후광 효과 없음)
- 모바일: 가상 조이스틱, 화면 드래그 시선, 사진 터치·핀치 줌·더블탭 1x↔2x, 안드로이드 뒤로가기로 모달 닫기
- 사진은 `images.weserv.nl` 경유 WebP(긴 변 1600px, 품질 78)로 미리 불러오고, 실패 시 원본 URL로 대체합니다. Dropbox 공유 링크는 `dl.dropboxusercontent.com` 직접 링크로 변환해 사용합니다.
- 배경 음악(입장 후 자동 재생, HUD 버튼으로 끄기/켜기), FINAL ROOM 음악 전환(1.2s 페이드)
- OG/공유 미리보기 기본값은 `index.html`의 정적 태그, 브라우저 실행 중에는 관리자 `settings.og*` 값으로 갱신됩니다.

## 관리자 편집 항목

- 기본 설정: 전시 제목, 인트로, 커플 정보, 예식 일시·장소, 대표 사진 URL, OG 설정, 이동 속도·카메라·캐릭터 크기, 배경 음악 URL·음량
- 1층/2층 공간: ROOM 01~03·FINAL ROOM 이름·부제·소개, 사진 URL·제목·캡션·게시 여부·액자 위치(평면 선택 UI), 메시지룸 크레디트와 음악. 2층 공간 탭의 `2층 공간 표시`를 끄면 오픈 계단실과 2층 전시관이 숨겨지고 단층 갤러리의 웰컴 사인 벽만 표시됩니다
- 입구 관리: 좌·우 대자보 제목·본문, 입구 홀 좌·우 16:9 액자 이미지·제목·캡션 (2층 공간 대자보는 `2층 공간 > 대자보 설정`)

## `content.json` 구조 개요

```json
{
  "settings": { "title": "모두가 행복한 결혼식", "groom": "최태범", "bride": "이영아", "musicUrl": "", "musicVolume": 0.28, "coverPhotoUrl": "", "ogImageUrl": "", "ogTitle": "", "ogDescription": "" },
  "rooms": [{ "id": "beginning", "name": "처음 만난 날", "subtitle": "ROOM 01 · THE BEGINNING", "published": true }],
  "photos": [{ "id": "…", "roomId": "beginning", "wall": "side", "side": 1, "slot": 0, "url": "Dropbox 공유 URL", "displayUrl": "…", "title": "", "caption": "", "order": 0, "published": true }],
  "posters": [{ "id": "poster-welcome-left", "roomId": "welcome", "side": -1, "title": "", "body": "", "published": true }],
  "entranceFrames": [{ "id": "frame-welcome-left", "side": -1, "title": "", "caption": "", "imageUrl": "", "published": true }],
  "credits": { "title": "A MESSAGE TO YOU", "speed": 22, "showPause": true, "blocks": [{ "text": "…", "size": 15, "space": 44 }] },
  "secondSpace": { "enabled": true, "title": "2층 공간", "rooms": [], "photos": [], "posters": [], "credits": { }, "creditsMusicUrl": "" }
}
```

초기 `content.json`은 `js/main.js`의 `DEFAULT_CONTENT`를 `normalizeContent`로 정규화한 기본값입니다(사진 0장, 좌·우 대자보/액자 슬롯 포함). 실제 사진과 문구는 사용자가 관리자에서 직접 등록합니다.

## 로컬에서 확인하기

빌드·npm 명령은 없습니다. 저장소 루트에서 정적 서버 하나만 띄우면 됩니다.

```bash
python3 -m http.server 8000
# 공개: http://localhost:8000/   관리자: http://localhost:8000/admin/
```

## 렌더링 성능 · 그래픽 품질

저사양 GPU(Intel N100 등)에서도 부드럽게 돌도록 `js/main.js`가 다음을 적용합니다.

- **실시간 조명 풀**: 방별 PointLight 22개(1·2층)와 대자보 SpotLight 4개를 모두 켜 두지 않고, 원래 조명 정의(위치·색·세기·거리)는 그대로 둔 채 플레이어에게 가까운 **PointLight 8개 + SpotLight 2개**만 고정 크기 풀에 배정합니다. 라이트 개수가 항상 같아 셰이더 재컴파일(스터터)이 없습니다.
- **블룸 절반 해상도**: UnrealBloomPass를 균형·부드럽게 모드에서 0.5배 해상도로 계산합니다(픽셀 부하 1/4).
- **화질 프리셋**(`localStorage`의 `wedding-gallery-quality-v1`에 기억, 갤러리 우하단 `그래픽 · 균형` 버튼으로 전환):

| 모드 | pixelRatio 상한 | 블룸 | 그림자 맵 | anisotropy |
| --- | --- | --- | --- | --- |
| 부드럽게 | 1.0 | 끔(직접 렌더) | 끔 | 2 |
| 균형(기본) | 1.25 | 0.5배 해상도 | 1024 | 4 |
| 고화질 | 1.7 | 원래 해상도 | 2048 | 8 |

## 참고

- GitHub Pages(무료)는 공개 저장소에서만 동작합니다. 이 저장소는 Public입니다.
- 사진은 외부 링크(Dropbox 등)로만 연결하므로 저장소 용량은 HTML/CSS/JS/JSON 수 KB 수준입니다.
- GitHub Pages 재빌드에는 보통 30초~2분이 걸립니다. 관리자에서 저장 직후 공개 페이지가 아직 이전 상태이면 잠시 뒤 새로고침하세요.
