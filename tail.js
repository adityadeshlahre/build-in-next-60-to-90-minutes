import fs from "fs";

fs.writeFileSync(
  "input.log",
  Array.from({ length: 1000 }, () => Math.random()).join("\n"),
);

const handle = await fs.promises.open("./input.log", "r");
const { size } = await handle.stat();
console.log(size);

async function tail(file, n = 10) {
  const handle = await fs.promises.open(file, "r");

  const { size } = await handle.stat();

  const chunk = 4096;
  let position = size;
  let data = "";
  let line = 0;

  while (position > 0 && line <= n) {
    const start = Math.max(0, position - chunk);
    const length = position - start;
    const buffer = Buffer.alloc(length);
    await handle.read(buffer, 0, length, start);
    data = buffer.toString() + data;
    line = (data.match(/\n/g) || []).length;
    position = start;
  }

  const result = data.split("\n").slice(-n);
  console.log(result.join("\n"));
  await handle.close();
}

tail("./input.log");
await handle.close();
fs.unlinkSync("./input.log");
