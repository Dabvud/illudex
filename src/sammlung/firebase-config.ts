import type { FirebaseOptions } from "firebase/app";

// Öffentliche Web-Konfiguration (kein Geheimnis), Projekt von Schnellwort mitgenutzt; Schutz über Datenbankregeln.
export const FIREBASE_CONFIG: FirebaseOptions | null = {
  apiKey: "AIzaSyCct7zS3Py3z_v0uL9xEcPr6-NykYR0pnM",
  authDomain: "schnellwort.firebaseapp.com",
  databaseURL: "https://schnellwort-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "schnellwort",
  storageBucket: "schnellwort.firebasestorage.app",
  messagingSenderId: "247870076393",
  appId: "1:247870076393:web:f206794ef3e83cb6270778",
};
