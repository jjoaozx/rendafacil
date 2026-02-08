import express from "express";
import mercadopago from "mercadopago";
import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import { v4 as uuid } from "uuid";

const app = express();
app.use(express.json());

/* ======================
   CONFIGURAÇÕES
====================== */

const ACCESS_TOKEN = "COLE_SEU_ACCESS_TOKEN";
const PUBLIC_KEY = "COLE_SUA_PUBLIC_KEY";
const SITE_URL = "https://SEU-SITE.onrender.com";

mercadopago.configure({
  access_token: ACCESS_TOKEN
});

/* ======================
   BANCO SIMPLES
====================== */

const adapter = new JSONFile("db.json");

const defaultData = {
  users: []
};

const db = new Low(adapter, defaultData);

await db.read();

db.data ||= defaultData;

await db.write();

/* ======================
   PÁGINA ÚNICA (HTML)
====================== */

app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>RendaFácil AI</title>
<script src="https://sdk.mercadopago.com/js/v2"></script>

<style>
body{
  font-family:Arial;
  background:#111;
  color:white;
  text-align:center;
  padding:30px;
}
.card{
  background:#1e1e1e;
  padding:20px;
  border-radius:12px;
  max-width:320px;
  margin:auto;
}
input,button{
  width:100%;
  padding:10px;
  margin:6px 0;
  border:none;
  border-radius:8px;
}
button{
  background:#00e676;
  font-weight:bold;
}
</style>
</head>

<body>

<div class="card" id="auth">
<h2>RendaFácil AI</h2>
<input id="email" placeholder="Email">
<input id="pass" type="password" placeholder="Senha">
<button onclick="register()">Cadastrar</button>
<button onclick="login()">Entrar</button>
</div>

<div class="card" id="dash" style="display:none">
<h2>Dashboard</h2>
<p id="status"></p>
<button id="premium">⭐ Assinar Premium R$19,90</button>
<button onclick="logout()">Sair</button>
</div>

<script>

const mp = new MercadoPago("${PUBLIC_KEY}");

function saveUser(u){
  localStorage.user = JSON.stringify(u);
  location.reload();
}

function logout(){
  localStorage.removeItem("user");
  location.reload();
}

function register(){
 fetch("/register",{
  method:"POST",
  headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   email:email.value,
   password:pass.value
  })
 }).then(r=>r.json()).then(saveUser);
}

function login(){
 fetch("/login",{
  method:"POST",
  headers:{"Content-Type":"application/json"},
  body:JSON.stringify({
   email:email.value,
   password:pass.value
  })
 }).then(r=>r.json()).then(u=>{
   if(!u) return alert("Erro no login");
   saveUser(u);
 });
}

const user = JSON.parse(localStorage.user || "null");

if(user){
  auth.style.display="none";
  dash.style.display="block";
  status.innerText = user.premium ? "⭐ Premium ativo" : "Plano grátis";

  premium.onclick = async ()=>{
   const res = await fetch("/criar-pagamento",{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({userId:user.id})
   });

   const data = await res.json();

   mp.checkout({
     preference:{id:data.id},
     autoOpen:true
   });
  }
}

</script>
</body>
</html>
`);
});

/* ======================
   API
====================== */

app.post("/register", async (req,res)=>{
  const user = {
    id: uuid(),
    ...req.body,
    premium:false
  };

  db.data.users.push(user);
  await db.write();
  res.json(user);
});

app.post("/login", async (req,res)=>{
  const user = db.data.users.find(u =>
    u.email===req.body.email &&
    u.password===req.body.password
  );

  res.json(user || null);
});

app.post("/criar-pagamento", async (req,res)=>{

  const preference = {
    items:[{
      title:"Plano Premium",
      quantity:1,
      currency_id:"BRL",
      unit_price:19.9
    }],
    metadata:{ userId:req.body.userId },
    notification_url: SITE_URL + "/webhook"
  };

  const response = await mercadopago.preferences.create(preference);

  res.json({ id: response.body.id });
});

app.post("/webhook", async (req,res)=>{

  if(req.body.type==="payment"){

    const payment = await mercadopago.payment.findById(req.body.data.id);

    if(payment.body.status==="approved"){

      const userId = payment.body.metadata.userId;

      const user = db.data.users.find(u=>u.id===userId);

      if(user){
        user.premium = true;
        await db.write();
      }
    }
  }

  res.sendStatus(200);
});

app.listen(3000, ()=>console.log("🔥 Rodando em http://localhost:3000"));
