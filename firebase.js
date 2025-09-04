// admin_app/firebase.js
import { initializeApp, getApps, getApp } from "firebase/app";
import {
  initializeAuth,
  getAuth,
  getReactNativePersistence,
} from "firebase/auth";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
import { getFirestore } from "firebase/firestore";
import { getFunctions } from "firebase/functions";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyB9ThIDs4hNy_IUTHmIwGPYjhbS-rbmGYM",
  authDomain: "cambridge-school-e4a8f.firebaseapp.com",
  databaseURL: "https://cambridge-school-e4a8f-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "cambridge-school-e4a8f",
  storageBucket: "cambridge-school-e4a8f.firebasestorage.app",
  messagingSenderId: "586644599616",
  appId: "1:586644599616:web:ef120c3f3448ca65a180a5",
  measurementId: "G-L6QFTR85TC",
};

// App
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

// Auth (RN): initializeAuth faqat bir marta
let auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(ReactNativeAsyncStorage),
  });
} catch (e) {
  // Agar oldin initialize bo‘lgan bo‘lsa, shu yerdan olamiz
  auth = getAuth(app);
}

// Firestore / Functions / Storage
const firestore = getFirestore(app);
// FUNCTIONS REGIONNI ANIQLAB QO'YING: agar pastda us-central1 deploy qilsak, shuni yozamiz.
const functions = getFunctions(app, "us-central1");
const storage = getStorage(app);

export { app, auth, firestore, functions, storage };
export default app;
