require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const axios = require("axios");
const { GoogleAuth } = require("google-auth-library");
const jwt = require("jsonwebtoken");
const fs = require("fs");

const app = express();

app.use(express.json());
app.use(express.static("public"));

//////////////////////////////////////////////////////
// CONECTAR MONGODB
//////////////////////////////////////////////////////

mongoose.connect("mongodb://127.0.0.1:27017/loyalty");

//////////////////////////////////////////////////////
// MODELOS
//////////////////////////////////////////////////////

const User = require("./models/User");
const Transaction = require("./models/Transaction");

//////////////////////////////////////////////////////
// TOKEN GOOGLE
//////////////////////////////////////////////////////

async function getGoogleAccessToken() {

  const auth = new GoogleAuth({
    keyFile: process.env.GOOGLE_APPLICATION_CREDENTIALS,
    scopes: ["https://www.googleapis.com/auth/wallet_object.issuer"]
  });

  const client = await auth.getClient();
  const accessToken = await client.getAccessToken();

  return accessToken.token;
}

//////////////////////////////////////////////////////
// CREAR USUARIO + TARJETA
//////////////////////////////////////////////////////

app.post("/create-user", async (req, res) => {

  try {

    const user = await User.create({
      name: req.body.name || "Cliente",
      qrCode: "USER" + Date.now(),
      points: 0
    });

    const objectId = `${process.env.GOOGLE_ISSUER_ID}.${user._id}`;

    const loyaltyObject = {

      id: objectId,
      classId: process.env.GOOGLE_CLASS_ID,
      state: "ACTIVE",

      accountId: user._id.toString(),
      accountName: user.name,

      barcode: {
        type: "QR_CODE",
        value: user._id.toString(),
        alternateText: "Escanear en tienda"
      },

      loyaltyPoints: {
        balance: {
          string: "0"
        }
      }

    };

    const accessToken = await getGoogleAccessToken();

    await axios.post(
      "https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject",
      loyaltyObject,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    user.googleObjectId = objectId;
    await user.save();

    const serviceAccount = JSON.parse(
      fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)
    );

    const token = jwt.sign(
      {
        iss: serviceAccount.client_email,
        aud: "google",
        origins: [],
        typ: "savetowallet",
        payload: {
          loyaltyObjects: [
            { id: objectId }
          ]
        }
      },
      serviceAccount.private_key,
      { algorithm: "RS256" }
    );

    const saveLink = `https://pay.google.com/gp/v/save/${token}`;

    res.json({
      user,
      googleWalletLink: saveLink
    });

  } catch (error) {

    console.error(error.response?.data || error.message);
    res.status(500).json({ error: "Error creando tarjeta en Google Wallet" });

  }

});

//////////////////////////////////////////////////////
// SUMAR PUNTOS
//////////////////////////////////////////////////////

app.get("/scan", async (req, res) => {

  try {

    const { userId, points } = req.query;

    if (!userId || !points) {
      return res.send("Faltan datos");
    }

    const user = await User.findById(userId);

    if (!user) {
      return res.send("Usuario no encontrado");
    }

    const pts = parseInt(points);

    user.points += pts;
    await user.save();

    await Transaction.create({
      userId: user._id,
      points: pts,
      type: "scan"
    });

    const accessToken = await getGoogleAccessToken();

    await axios.patch(
      `https://walletobjects.googleapis.com/walletobjects/v1/loyaltyObject/${user.googleObjectId}`,
      {
        loyaltyPoints: {
          balance: {
            string: user.points.toString()
          }
        }
      },
      {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    );

    res.send(`✅ ${pts} puntos agregados. Total: ${user.points}`);

  } catch (error) {

    console.error(error);
    res.send("Error al sumar puntos");

  }

});

//////////////////////////////////////////////////////
// PANEL CLIENTE
//////////////////////////////////////////////////////

app.get("/user/:id", async (req, res) => {

  const user = await User.findById(req.params.id);

  if (!user) {
    return res.send("Usuario no encontrado");
  }

  res.send(`

<h2>${user.name}</h2>

<h3>Puntos actuales: ${user.points}</h3>

<button onclick="addPoints(5)">+5 puntos</button>
<button onclick="addPoints(10)">+10 puntos</button>
<button onclick="addPoints(20)">+20 puntos</button>

<script>

function addPoints(points){

fetch("/scan?userId=${user._id}&points="+points)
.then(()=>location.reload())

}

</script>

`);

});

//////////////////////////////////////////////////////
// ESCANER QR
//////////////////////////////////////////////////////

app.get("/scanner", (req, res) => {

res.send(`

<!DOCTYPE html>
<html>

<head>

<title>Escanear Cliente</title>

<script src="https://unpkg.com/html5-qrcode"></script>

</head>

<body>

<h2>Escanear QR del cliente</h2>

<div id="reader" style="width:300px"></div>

<script>

function onScanSuccess(decodedText) {

window.location.href = "/user/" + decodedText;

}

let scanner = new Html5QrcodeScanner(
"reader",
{ fps: 10, qrbox: 250 }
);

scanner.render(onScanSuccess);

</script>

</body>

</html>

`);

});

//////////////////////////////////////////////////////
// HISTORIAL
//////////////////////////////////////////////////////

app.get("/history/:id", async (req,res)=>{

const transactions = await Transaction.find({
userId:req.params.id
}).sort({date:-1})

res.json(transactions)

})

//////////////////////////////////////////////////////
// REGISTRO
//////////////////////////////////////////////////////

app.get("/register", (req, res) => {

res.send(`

<h2>Obtén tu tarjeta de fidelidad</h2>

<input id="name" placeholder="Tu nombre">

<button onclick="register()">Crear tarjeta</button>

<script>

async function register(){

const name = document.getElementById("name").value;

const res = await fetch("/create-user",{
method:"POST",
headers:{
"Content-Type":"application/json"
},
body: JSON.stringify({name})
});

const data = await res.json();

window.location.href = data.googleWalletLink;

}

</script>

`);

});

//////////////////////////////////////////////////////
// INICIAR SERVIDOR
//////////////////////////////////////////////////////

app.listen(3000,"0.0.0.0",()=>{

console.log("Servidor corriendo en puerto 3000")

});