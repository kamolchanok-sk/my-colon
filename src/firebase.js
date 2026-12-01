import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAZtbyJ7Alf060nLq_b2YsnHhwzGdWAsxA",
  authDomain: "test-98110.firebaseapp.com",
  projectId: "test-98110",
  storageBucket: "test-98110.firebasestorage.app",
  messagingSenderId: "448952215094",
  appId: "1:448952215094:web:b77871c8f0c2d5f0ad9a97",
  measurementId: "G-7NRYTHHLJS"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
