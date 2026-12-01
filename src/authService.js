// 🔐 ยืนยันตัวตนกับ Firebase Auth
// - คนไข้: LIFF ID token -> functions/liffAuth -> Firebase custom token (uid = LINE userId)
// - เจ้าหน้าที่: username/password -> functions/medicalLogin -> Firebase custom token (claim staff=true)
// Firestore / Storage rules ใช้ข้อมูลนี้ตัดสินว่าใครอ่าน/เขียนอะไรได้
import liff from "@line/liff";
import { signInWithCustomToken, signOut } from "firebase/auth";
import { auth } from "./firebase";

export const FUNCTIONS_BASE = "https://us-central1-test-98110.cloudfunctions.net";
const LIFF_ID = "2011162365-bAx1THHG";
const RELOGIN_FLAG = "liff_relogin_for_firebase";

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

/** เรียกหลัง liff.init() + ล็อกอิน LINE แล้ว: ทำให้ Firebase รู้ว่าเป็นคนไข้คนนี้ */
export async function ensurePatientAuth() {
  await auth.authStateReady();
  if (!liff.id) await liff.init({ liffId: LIFF_ID });
  if (!liff.isLoggedIn()) {
    liff.login({ redirectUri: window.location.href });
    return new Promise(() => {});                        // รอ redirect ไปหน้า LINE login
  }

  const lineUserId = liff.getDecodedIDToken()?.sub || (await liff.getProfile()).userId;
  const current = auth.currentUser;
  if (current && current.uid === lineUserId) return current;
  if (current) await signOut(auth);                     // เช่น เคย login เจ้าหน้าที่ไว้ในเครื่องเดียวกัน

  const idToken = liff.getIDToken();
  if (!idToken) {
    throw new Error('ไม่พบ LINE ID token: ต้องเปิด scope "openid" ในการตั้งค่า LIFF (LINE Developers)');
  }
  const { res, data } = await postJson(`${FUNCTIONS_BASE}/liffAuth`, { idToken });
  if (!res.ok || !data.token) {
    // ID token ของ LINE หมดอายุ -> ให้ login LINE ใหม่ 1 ครั้ง
    if (data.code === "invalid_id_token" && !liff.isInClient() && !sessionStorage.getItem(RELOGIN_FLAG)) {
      sessionStorage.setItem(RELOGIN_FLAG, "1");
      liff.logout();
      liff.login({ redirectUri: window.location.href });
      return new Promise(() => {});
    }
    throw new Error(data.error || "ยืนยันตัวตนไม่สำเร็จ กรุณาปิดแล้วเปิดหน้านี้ใหม่");
  }
  sessionStorage.removeItem(RELOGIN_FLAG);
  return (await signInWithCustomToken(auth, data.token)).user;
}

/** เจ้าหน้าที่ login: คืน { name, role } หรือ throw พร้อมข้อความภาษาไทย */
export async function staffLogin(username, password) {
  const { res, data } = await postJson(`${FUNCTIONS_BASE}/medicalLogin`, { username, password });
  if (!res.ok || !data.token) throw new Error(data.error || "เข้าสู่ระบบไม่สำเร็จ");
  await signInWithCustomToken(auth, data.token);
  return { name: data.name, role: data.role };
}

export async function staffLogout() {
  await signOut(auth);
}

/** fetch ที่แนบ Firebase ID token ไปด้วย (ใช้เรียก Cloud Functions ที่ต้องยืนยันตัวตน) */
export async function authFetch(url, options = {}) {
  const user = auth.currentUser;
  const token = user ? await user.getIdToken() : null;
  return fetch(url, {
    ...options,
    headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
}
