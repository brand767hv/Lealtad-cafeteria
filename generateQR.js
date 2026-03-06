const QRCode = require("qrcode");

// Cambia esta IP por la de tu computadora
const baseURL = "http://192.168.1.10:3000";

async function generateQR() {

  await QRCode.toFile("qr_5.png", `${baseURL}/scan?points=5`);
  await QRCode.toFile("qr_15.png", `${baseURL}/scan?points=15`);
  await QRCode.toFile("qr_20.png", `${baseURL}/scan?points=20`);

  console.log("QR generados correctamente");
}

generateQR();