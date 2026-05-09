const V = require('vigemclient');
const client = new V();
client.connect();
const c = client.createX360Controller();
c.connect();
c.axis.leftX.setValue(1.0); // Test if it likes floats?
console.log("X:", c.axis.leftX.getValue ? c.axis.leftX.getValue() : 'no get');
c.button.A.setValue(true);
console.log("A is true");
setTimeout(() => { c.disconnect(); client.disconnect(); process.exit(0); }, 500);
