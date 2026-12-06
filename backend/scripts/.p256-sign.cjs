// usage: node .p256-sign.cjs gen | sign <privHex> <digestHex>
const { p256 } = require("@noble/curves/p256");
const [cmd, a, b] = process.argv.slice(2);
if (cmd === "gen") {
  const priv = p256.utils.randomPrivateKey();
  const pub = p256.getPublicKey(priv, false); // 0x04 | x | y
  const hex = (u) => Buffer.from(u).toString("hex");
  console.log(hex(priv), "0x" + hex(pub.slice(1, 33)), "0x" + hex(pub.slice(33, 65)));
} else {
  const sig = p256.sign(Buffer.from(b.replace(/^0x/, ""), "hex"), Buffer.from(a, "hex"), { lowS: true, prehash: false });
  console.log("0x" + sig.toCompactHex());
}
