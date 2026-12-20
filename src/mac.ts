import koffi from 'koffi';
// In-process APIs use this app's Accessibility grant, without a separate script helper.
koffi.load('/System/Library/Frameworks/AppKit.framework/AppKit');
const objc = koffi.load('/usr/lib/libobjc.A.dylib');
const cls = objc.func('objc_getClass', 'void*', ['str']);
const sel = objc.func('sel_registerName', 'void*', ['str']);
const object = objc.func('objc_msgSend', 'void*', ['void*', 'void*']);
const pid = objc.func('objc_msgSend', 'int32', ['void*', 'void*']);
const running = objc.func('objc_msgSend', 'void*', ['void*', 'void*', 'int32']);
const activate = objc.func('objc_msgSend', 'bool', ['void*', 'void*', 'uint64']);
const cg = koffi.load('/System/Library/Frameworks/CoreGraphics.framework/CoreGraphics');
const create = cg.func('CGEventCreateKeyboardEvent', 'void*', ['void*', 'uint16', 'bool']);
const flags = cg.func('CGEventSetFlags', 'void', ['void*', 'uint64']);
const post = cg.func('CGEventPost', 'void', ['uint32', 'void*']);
const cf = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
const release = cf.func('CFRelease', 'void', ['void*']);
export function frontmostPid(): number {
  const workspace = object(cls('NSWorkspace'), sel('sharedWorkspace'));
  const front = object(workspace, sel('frontmostApplication'));
  return front ? pid(front, sel('processIdentifier')) : 0;
}
export async function pasteTo(pidNumber: number) {
  const target = running(cls('NSRunningApplication'), sel('runningApplicationWithProcessIdentifier:'), pidNumber);
  if (!target || !activate(target, sel('activateWithOptions:'), 2)) throw Error('Target unavailable');
  await new Promise(resolve => setTimeout(resolve, 180));
  if (frontmostPid() !== pidNumber) throw Error('Target not focused');
  const down = create(null, 9, true), up = create(null, 9, false);
  if (!down || !up) { if(down)release(down); if(up)release(up); throw Error('Keyboard event unavailable'); }
  try { flags(down, 1 << 20); flags(up, 1 << 20); post(0, down); post(0, up); }
  finally { release(down); release(up); }
}
