// Lấy OpenAPI từ API đang chạy rồi sinh kiểu. Không sửa tay hai file kết quả.
import { writeFile } from "node:fs/promises";
import openapiTS, { astToString } from "openapi-typescript";

const url = process.env.OPENAPI_URL ?? "http://127.0.0.1:8000/openapi.json";
const response = await fetch(url);
if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
const schema = await response.json();
await writeFile("lib/openapi.json", JSON.stringify(schema, null, 2) + "\n");
await writeFile("lib/api-schema.d.ts", "// Sinh bởi npm run gen:api. Không sửa tay.\n" + astToString(await openapiTS(schema)));
