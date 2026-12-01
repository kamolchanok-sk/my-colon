import liff from "@line/liff";

const LIFF_ID = "2011162365-bAx1THHG";
const RETRY_FLAG_KEY = "liff_auto_retry_done";

// เก็บ Promise ของการ init ไว้ตัวเดียวทั้งแอป กัน liff.init() ถูกเรียกซ้ำซ้อน
let liffInitPromise = null;

export function initLiff() {
  if (!liffInitPromise) {
    liffInitPromise = liff
      .init({ liffId: LIFF_ID })
      .then((result) => {
        // init ผ่านแล้ว เคลียร์ flag ไว้ เผื่อ error จริงๆ รอบหน้าจะได้ retry ได้อีก
        sessionStorage.removeItem(RETRY_FLAG_KEY);
        return result;
      })
      .catch((err) => {
        liffInitPromise = null;

        // ⚠️ กรณี token ที่ค้างอยู่ใน localStorage ของเครื่อง (มักเจอบน iOS) เสีย/หมดอายุ
        // จนกู้คืนไม่ได้ -> LINE จะตอบ error แนว "invalid_request ... access token expired"
        // ให้ logout (เคลียร์ token เก่าทิ้งจากเครื่อง) แล้ว reload ใหม่อัตโนมัติ 1 ครั้ง
        const isAuthError = /invalid_request|access token|expired/i.test(
          err?.message || ""
        );
        const alreadyRetried = sessionStorage.getItem(RETRY_FLAG_KEY);

        if (isAuthError && !alreadyRetried) {
          sessionStorage.setItem(RETRY_FLAG_KEY, "1");
          try {
            liff.logout();
          } catch (e) {
            // เพิกเฉยได้ ถ้า logout เองก็ error (แปลว่าไม่มี session ให้ logout อยู่แล้ว)
          }
          window.location.reload();
        }

        throw err;
      });
  }
  return liffInitPromise;
}

export default liff;
