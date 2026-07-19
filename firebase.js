// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAZEoTJtIR5_0CqP_mRYjmWjvB_xJfgZnA",
  authDomain: "nidhi-mehndi-booking-df09e.firebaseapp.com",
  projectId: "nidhi-mehndi-booking-df09e",
  storageBucket: "nidhi-mehndi-booking-df09e.firebasestorage.app",
  messagingSenderId: "322955960503",
  appId: "1:322955960503:web:f20193516781aa95ba6d32",
};

const app = initializeApp(firebaseConfig);

const db = getFirestore(app);

export { db, collection, addDoc, serverTimestamp };
