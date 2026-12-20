/* 아이폰 앱 틀 — apps.json 한 곳이 정본. 앱마다 apps/<key>/ 에 Capacitor 프로젝트를 세운다(라이브 주소를 띄운다) */
const fs = require('fs'), path = require('path'), cp = require('child_process');
const A = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8'));
const only = process.argv[2];
const ROOT = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));   /* 플러그인 판은 맨 위 package.json 한 곳 */
/* 권한 — 웹 화면이 쓰는 기기 기능마다 Info.plist 안내 글이 있어야 한다
   ★2026-12-03 — 1.0.0 세 앱에 안내 글이 하나도 없었다. 그러면 앱 안에서 카메라(QR 입장)가 아예 열리지 않고(getUserMedia 없음)
     위치는 묻지도 않으며, 사진 고르기에서 「사진 찍기」를 누르면 앱이 꺼진다. 소개 글에 적은 권한이 앱에서는 안 되는 꼴이었다. */
const PERM_KEY = { camera: 'NSCameraUsageDescription', location: 'NSLocationWhenInUseUsageDescription', mic: 'NSMicrophoneUsageDescription', speech: 'NSSpeechRecognitionUsageDescription' };
const PERM_USE = {
  /* ★2026-12-10 — 「getUserMedia( 가 있으면 카메라」였다 → 마이크만 쓰는 ROI 회의록이 카메라 안내 글을 요구받았다.
     넘기는 값에 video/audio 가 켜져(true·{…}) 있는지로 가른다. 기존 여섯 앱 라이브 화면으로 옛·새 판정이 같은 것을 쟀다(12-10). */
  camera: /getUserMedia\s*\(\s*\{[\s\S]{0,300}?\bvideo\s*:\s*(true|\{)|type=["']file["'][^>]*accept=["'][^"']*image/,
  location: /geolocation\.(getCurrentPosition|watchPosition)\s*\(/,
  mic: /SpeechRecognition|getUserMedia\s*\(\s*\{[\s\S]{0,300}?\baudio\s*:\s*(true|\{)/,
  speech: /SpeechRecognition/,
};
for (const a of A) {
  if (only && a.key !== only) continue;
  const d = path.join(__dirname, 'apps', a.key); fs.mkdirSync(path.join(d, 'www'), { recursive: true });
  if (!fs.existsSync(path.join(d, 'node_modules'))) fs.symlinkSync('../../node_modules', path.join(d, 'node_modules'));
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name: 'app-' + a.key, private: true, version: '1.0.0', dependencies: ROOT.dependencies, devDependencies: ROOT.devDependencies }, null, 2));
  fs.writeFileSync(path.join(d, 'capacitor.config.json'), JSON.stringify({
    appId: a.appId, appName: a.name, webDir: 'www',
    server: { url: a.url, allowNavigation: [a.host, '*.firebaseapp.com', 'accounts.google.com', '*.kakao.com', 'nid.naver.com'].concat(a.nav || []), errorPath: 'offline.html' },   /* nav = 앱마다 더 열어 둘 곳(아파트 = KICC 결제창) */
    ios: { contentInset: 'never', backgroundColor: a.bg, limitsNavigationsToAppBoundDomains: false },
    plugins: { SplashScreen: { launchShowDuration: 800, backgroundColor: a.bg, showSpinner: false }, StatusBar: { style: a.style, overlaysWebView: false, backgroundColor: a.bg },
      /* 앱 알림 = Firebase 메시징(FCM 토큰 — 웹 알림과 같은 서버 보내기 손으로 받는다) · 로그인 = 기기 자체 Apple·구글 로그인 → 웹 Firebase 에 넘긴다(skipNativeAuth) */
      FirebaseMessaging: { presentationOptions: ['badge', 'sound', 'alert'] },
      FirebaseAuthentication: { skipNativeAuth: true, providers: ['apple.com', 'google.com'] } },
    experimental: { ios: { spm: { swiftToolsVersion: '6.1', packageOptions: { '@capacitor-firebase/authentication': { symlink: true }, '@capacitor-firebase/messaging': { symlink: true } }, packageTraits: { '@capacitor-firebase/authentication': ['Google'] } } } },
  }, null, 2));
  /* 인터넷이 끊겼을 때 보이는 앱 안 화면(빈 화면 대신) */
  fs.writeFileSync(path.join(d, 'www', 'index.html'), `<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${a.name}</title><script>location.replace(${JSON.stringify(a.url)})</script>`);
  fs.writeFileSync(path.join(d, 'www', 'offline.html'), `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${a.name}</title>
<style>html,body{margin:0;height:100%;background:${a.bg};color:${a.style === 'DARK' ? '#E8EAF0' : '#0B1020'};font:16px -apple-system,'Apple SD Gothic Neo',sans-serif;display:grid;place-items:center;text-align:center}button{margin-top:22px;height:46px;padding:0 26px;border:0;border-radius:12px;background:#2F55FF;color:#fff;font:600 16px inherit}</style>
<div><b style="font-size:20px">인터넷에 연결되어 있지 않습니다</b><p style="opacity:.7;margin:10px 0 0">연결을 확인한 뒤 다시 시도해 주십시오.</p><button onclick="location.replace(${JSON.stringify(a.url)})">다시 시도</button></div></html>`);
  if (!fs.existsSync(path.join(d, 'ios'))) cp.execSync('npx cap add ios', { cwd: d, stdio: 'inherit' });
  cp.execSync('npx cap sync ios', { cwd: d, stdio: 'inherit' });
  patchIos(d, a);
  checkPerms(d, a);
  /* 앱 아이콘 — res/<key>-1024.png(알파 없는 1024) 한 장에서 iOS 크기 전부
     시작 화면 — res/<key>-splash.png(2732 정사각 · 그 앱이 웹에서 처음 띄우는 로고와 같은 글꼴·색·바탕) 한 장에서
     ★2026-12-03 — 시작 화면 그림을 주지 않아 Capacitor 기본 그림(흰 바탕 파란 무늬)이 1.0.0 세 앱에 그대로 나갔다(사장님 실기기 화면) */
  fs.mkdirSync(path.join(d, 'assets'), { recursive: true }); fs.copyFileSync(path.join(__dirname, 'res', a.key + '-1024.png'), path.join(d, 'assets', 'icon-only.png'));
  fs.copyFileSync(path.join(__dirname, 'res', a.key + '-splash.png'), path.join(d, 'assets', 'splash.png'));
  const SP = path.join(d, 'ios/App/App/Assets.xcassets/Splash.imageset');
  for (const f of fs.readdirSync(SP)) if (/^splash-2732x2732/.test(f)) fs.unlinkSync(path.join(SP, f));   /* 옛 기본 그림은 걷는다(Contents.json 은 생성기가 새로 적는다) */
  cp.execSync(`npx capacitor-assets generate --ios --iconBackgroundColor '${a.bg}' --splashBackgroundColor '${a.bg}'`, { cwd: d, stdio: 'pipe' });
  checkSplash(SP, a.key);
  console.log('✔', a.key, a.appId);
}

/* 라이브 화면(그 앱이 띄우는 주소 + 같은 곳의 스크립트)을 받아, 쓰는 기능에 안내 글이 없으면 멈춘다 · 안내 글이 실제 Info.plist 에 들었는지도 되읽는다 */
function checkPerms(d, a) {
  const get = (u) => cp.execSync('curl -fsSL --max-time 30 ' + JSON.stringify(u), { maxBuffer: 64 << 20 }).toString('utf8');
  const html = get(a.url), base = new URL(a.url);
  let src = html;
  for (const m of html.matchAll(/<script[^>]+src=["']([^"']+)["']/g)) {
    const u = new URL(m[1], base); if (u.host !== base.host || /firebase|vendor\//.test(u.pathname)) continue;
    try { src += '\n' + get(u.href); } catch (_) {}
  }
  const pl = fs.readFileSync(path.join(d, 'ios/App/App/Info.plist'), 'utf8'), 틀림 = [];
  for (const [k, key] of Object.entries(PERM_KEY)) {
    const 씀 = PERM_USE[k].test(src), 글 = (a.perm || {})[k];
    if (씀 && !글) 틀림.push(k + ' 를 쓰는데 apps.json perm.' + k + ' 가 없다');
    if (글 && !pl.includes('<key>' + key + '</key>\n\t<string>' + 글 + '</string>')) 틀림.push(key + ' 가 Info.plist 에 안 들었다');
  }
  if (틀림.length) throw new Error(a.key + ' 권한 — ' + 틀림.join(' · '));
}

/* 시작 화면 검사 — Contents.json 이 가리키는 그림이 모두 있고, 그중 하나라도 Capacitor 기본 그림이면 멈춘다(빌드가 기본 그림으로 나가지 않게) */
function checkSplash(SP, key) {
  const DEFAULT = '1b5002b74a5500e697298ced06ca2811ac33f2771f236f3c720ff23243890530';   /* @capacitor/ios 틀의 splash-2732x2732.png */
  const imgs = (JSON.parse(fs.readFileSync(path.join(SP, 'Contents.json'), 'utf8')).images || []).filter((i) => i.filename);
  if (!imgs.length) throw new Error(key + ' 시작 화면 — Contents.json 에 그림이 없다');
  for (const i of imgs) {
    const f = path.join(SP, i.filename);
    if (!fs.existsSync(f)) throw new Error(key + ' 시작 화면 — 없는 그림을 가리킨다: ' + i.filename);
    if (require('crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex') === DEFAULT) throw new Error(key + ' 시작 화면 — Capacitor 기본 그림이 남았다: ' + i.filename);
  }
}

/* cap 이 만든 Xcode 프로젝트에 우리 값을 얹는다 — 여러 번 돌려도 같은 결과(이미 있으면 건너뜀) */
function patchIos(d, a) {
  const app = path.join(d, 'ios/App'), pbx = path.join(app, 'App.xcodeproj/project.pbxproj');
  let p = fs.readFileSync(pbx, 'utf8');
  if (!p.includes('CODE_SIGN_ENTITLEMENTS')) p = p.replace(/CODE_SIGN_STYLE = Automatic;/g, 'CODE_SIGN_ENTITLEMENTS = App/App.entitlements;\n\t\t\t\tCODE_SIGN_STYLE = Automatic;\n\t\t\t\tDEVELOPMENT_TEAM = 8G66DP2U52;');
  p = p.replace(/MARKETING_VERSION = [^;]+;/g, 'MARKETING_VERSION = 1.0.0;');

  p = p.replace(/TARGETED_DEVICE_FAMILY = "1,2";/g, 'TARGETED_DEVICE_FAMILY = 1;');   /* 아이폰 전용 — 아이패드 화면·심사를 따로 받지 않는다 */
  /* Firebase 설정 파일(GoogleService-Info.plist)을 앱 묶음 맨 위 자원으로 — config.xml 줄을 본떠 넣는다 */
  if (!p.includes('GoogleService-Info.plist')) {
    const B = 'F0E1D2C3B4A5968778695A01', R = 'F0E1D2C3B4A5968778695A02';
    p = p.replace(/(\t\t2FAD9763203C412B000D30F8 \/\* config\.xml in Resources \*\/ = \{[^\n]*\n)/, `$1\t\t${B} /* GoogleService-Info.plist in Resources */ = {isa = PBXBuildFile; fileRef = ${R} /* GoogleService-Info.plist */; };\n`)
         .replace(/(\t\t2FAD9762203C412B000D30F8 \/\* config\.xml \*\/ = \{[^\n]*\n)/, `$1\t\t${R} /* GoogleService-Info.plist */ = {isa = PBXFileReference; lastKnownFileType = text.plist.xml; path = "GoogleService-Info.plist"; sourceTree = "<group>"; };\n`)
         .replace(/(\t\t\t\t2FAD9762203C412B000D30F8 \/\* config\.xml \*\/,\n)/, `$1\t\t\t\t${R} /* GoogleService-Info.plist */,\n`)
         .replace(/(\t\t\t\t2FAD9763203C412B000D30F8 \/\* config\.xml in Resources \*\/,\n)/, `$1\t\t\t\t${B} /* GoogleService-Info.plist in Resources */,\n`);
    if ((p.match(/GoogleService-Info\.plist/g) || []).length !== 6) throw new Error('GoogleService-Info.plist 를 프로젝트에 넣지 못했다 — config.xml 줄 모양이 바뀌었다');
  }
  /* ★2026-12-21 시리 앱 단축어 — res/<앱>-intents.swift 가 있는 앱만 App/AppIntents.swift 로 넣고 프로젝트에 붙인다.
     문구가 한국어라 개발 언어도 ko 로 둔다(시리가 한국어 문구를 앱 기본 문구로 읽는다). AppDelegate.swift 줄을 본떠 넣는다. */
  const INT = path.join(__dirname, 'res', a.key + '-intents.swift');
  if (fs.existsSync(INT)) {
    fs.copyFileSync(INT, path.join(app, 'App', 'AppIntents.swift'));
    if (!p.includes('AppIntents.swift')) {
      const B = 'F0E1D2C3B4A5968778695A11', R = 'F0E1D2C3B4A5968778695A12';
      p = p.replace(/(\t\t504EC3081FED79650016851F \/\* AppDelegate\.swift in Sources \*\/ = \{[^\n]*\n)/, `$1\t\t${B} /* AppIntents.swift in Sources */ = {isa = PBXBuildFile; fileRef = ${R} /* AppIntents.swift */; };\n`)
           .replace(/(\t\t504EC3071FED79650016851F \/\* AppDelegate\.swift \*\/ = \{[^\n]*\n)/, `$1\t\t${R} /* AppIntents.swift */ = {isa = PBXFileReference; lastKnownFileType = sourcecode.swift; path = AppIntents.swift; sourceTree = "<group>"; };\n`)
           .replace(/(\t\t\t\t504EC3071FED79650016851F \/\* AppDelegate\.swift \*\/,\n)/, `$1\t\t\t\t${R} /* AppIntents.swift */,\n`)
           .replace(/(\t\t\t\t504EC3081FED79650016851F \/\* AppDelegate\.swift in Sources \*\/,\n)/, `$1\t\t\t\t${B} /* AppIntents.swift in Sources */,\n`);
      if ((p.match(/AppIntents\.swift/g) || []).length !== 6) throw new Error('AppIntents.swift 를 프로젝트에 넣지 못했다 — AppDelegate.swift 줄 모양이 바뀌었다');
    }
    p = p.replace(/developmentRegion = en;/, 'developmentRegion = ko;').replace(/knownRegions = \(\n(\t+)en,\n/, (m, t) => m.includes('ko,') ? m : `knownRegions = (\n${t}ko,\n${t}en,\n`);
  }
  fs.writeFileSync(pbx, p);
  fs.copyFileSync(path.join(__dirname, 'res', a.key + '-gsi.plist'), path.join(app, 'App', 'GoogleService-Info.plist'));
  fs.writeFileSync(path.join(app, 'App/App.entitlements'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>aps-environment</key><string>production</string><key>com.apple.developer.applesignin</key><array><string>Default</string></array></dict></plist>
`);
  const ip = path.join(app, 'App/Info.plist'); let pl = fs.readFileSync(ip, 'utf8');
  const add = (k, v) => { if (!pl.includes(`<key>${k}</key>`)) pl = pl.replace(/<dict>\n/, `<dict>\n\t<key>${k}</key>\n\t${v}\n`); };
  add('ITSAppUsesNonExemptEncryption', '<false/>');
  add('UIBackgroundModes', '<array><string>remote-notification</string></array>');
  const rev = (fs.readFileSync(path.join(__dirname, 'res', a.key + '-gsi.plist'), 'utf8').match(/<key>REVERSED_CLIENT_ID<\/key>\s*<string>([^<]+)<\/string>/) || [])[1];
  if (rev) add('CFBundleURLTypes', `<array><dict><key>CFBundleURLSchemes</key><array><string>${rev}</string></array></dict></array>`);
  pl = pl.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${a.name}$2`);
  /* 권한 안내 글 — apps.json 의 perm 이 정본(쓰는 기능만). 다시 돌리면 글을 새 값으로 갈아 끼운다 */
  for (const [k, key] of Object.entries(PERM_KEY)) {
    const v = (a.perm || {})[k], re = new RegExp('\\t<key>' + key + '</key>\\n\\t<string>[^<]*</string>\\n');
    pl = pl.replace(re, '');
    if (v) pl = pl.replace(/<dict>\n/, `<dict>\n\t<key>${key}</key>\n\t<string>${v}</string>\n`);
  }
  fs.writeFileSync(ip, pl);
  const ls = path.join(app, 'App/Base.lproj/LaunchScreen.storyboard'); let st = fs.readFileSync(ls, 'utf8');
  const hx = a.bg.replace('#', ''), c3 = [0, 2, 4].map((i) => (parseInt(hx.slice(i, i + 2), 16) / 255).toFixed(4));
  st = st.replace(/<color key="backgroundColor" (systemColor="systemBackgroundColor"|red="[^"]*" green="[^"]*" blue="[^"]*" alpha="1" colorSpace="custom" customColorSpace="sRGB")\/>/, `<color key="backgroundColor" red="${c3[0]}" green="${c3[1]}" blue="${c3[2]}" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>`);
  fs.writeFileSync(ls, st);
  const ad = path.join(app, 'App/AppDelegate.swift'); let s = fs.readFileSync(ad, 'utf8');
  /* 구글 로그인 복귀 주소는 SceneDelegateProxy 가 플러그인에 넘긴다(Capacitor 8 장면 방식) — 앱 쪽에 Firebase 를 직접 들이지 않는다 */
  if (!s.includes('capacitorDidRegisterForRemoteNotifications')) s = s.replace(/\n}\s*$/, `

    // 앱 알림 — 기기 토큰을 Capacitor 알림 플러그인에 넘긴다
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }

    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any], fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        NotificationCenter.default.post(name: Notification.Name.init("didReceiveRemoteNotification"), object: completionHandler, userInfo: userInfo)
    }
}
`);
  fs.writeFileSync(ad, s);
}
