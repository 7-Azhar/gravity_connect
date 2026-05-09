const V = require('vigemclient');
const client = new V();
client.connect();
const c = client.createX360Controller();
c.connect();
c.axis.dpadHorz.setValue(1); // right
c.axis.dpadVert.setValue(-1); // down?
console.log("Dpad setValue successful");
setTimeout(() => { c.disconnect(); process.exit(0); }, 500);
