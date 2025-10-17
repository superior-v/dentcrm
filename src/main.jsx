import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

// Import the functions you need from the Firebase SDK
import { initializeApp } from "firebase/app";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDI1mfn2yimYiY2maJ9yEt08JephI-eqgs",
  authDomain: "jayadentalclinic-177f9.firebaseapp.com",
  projectId: "jayadentalclinic-177f9",
  storageBucket: "jayadentalclinic-177f9.firebasestorage.app",
  messagingSenderId: "1067198094673",
  appId: "1:1067198094673:web:ae305563d334650ee1c770",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
