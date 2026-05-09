const ViGEmClient = require('vigemclient');
try {
  let client = new ViGEmClient();
  console.log("Client connected");
  client.connect();
  let controller = client.createX360Controller();
  controller.connect();
  console.log("X360 Controller connected!");
  setTimeout(() => {
    controller.disconnect();
    console.log("Disconnected.");
    process.exit(0);
  }, 1000);
} catch (e) {
  console.error("VIGEM ERROR:", e);
  process.exit(1);
}
