# Authentication Demo

一个用于学习 Node.js 身份认证流程的最小示例，演示：

- 用户名/邮箱和密码如何完成登录验证
- 密码如何使用 bcrypt 哈希保存（不保存明文密码）
- Access Token（短期 JWT）如何签发、验证并用于访问受保护接口
- Refresh Token 如何通过 HttpOnly Cookie 发送、轮换和注销
- 前端 API 请求如何携带 Access Token，以及遇到 401 时如何尝试刷新

> 这是教学示例，不是可直接用于生产环境的完整身份系统。用户数据和 Refresh Token 哈希目前保存在内存中，服务重启后会丢失；生产环境应使用数据库、HTTPS、限流、审计和完善的安全策略。

## 目录结构

```text
.
├── docs/
│   └── auth-flow.md       # 认证组件与请求时序
├── src/
│   ├── api.js             # 浏览器端 API 请求封装
│   ├── auth.js            # 注册、登录、Access Token 验证
│   ├── server.js          # Express API 与路由
│   └── token.js           # Refresh Token 生成、哈希、轮换和撤销
├── .env.example
├── .gitignore
└── package.json
```

## 运行

需要 Node.js 20 或更高版本。

1. 安装依赖：

   ```bash
   npm install
   ```

2. 复制环境变量模板并设置随机密钥：

   ```bash
   cp .env.example .env
   ```

   将 `JWT_ACCESS_SECRET` 替换为足够长的随机值。不要把真实的 `.env` 提交到 Git。

3. 启动服务：

   ```bash
   npm run dev
   ```

服务默认监听 `http://localhost:3000`。

## API 示例

注册：

```bash
curl -i -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"a-long-demo-password"}'
```

登录（响应体返回 Access Token，Refresh Token 通过 HttpOnly Cookie 设置）：

```bash
curl -i -c cookies.txt -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"a-long-demo-password"}'
```

访问受保护接口时，把登录响应中的 Access Token 放入请求头：

```bash
curl http://localhost:3000/me \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

刷新 Access Token（需要带上登录时保存的 Cookie）：

```bash
curl -i -b cookies.txt -c cookies.txt -X POST http://localhost:3000/auth/refresh
```

注销：

```bash
curl -i -b cookies.txt -X POST http://localhost:3000/auth/logout
```

## 重要安全说明

- 密码只在注册/登录请求中通过 HTTPS 传输；服务端使用 bcrypt 哈希，不可逆地保存密码摘要。
- Access Token 是短期凭证。示例客户端只把它保存在内存中，并通过 `Authorization: Bearer` 发送。
- Refresh Token 放在 `HttpOnly`、`SameSite=Strict` Cookie 中，JavaScript 无法直接读取；生产环境应在 HTTPS 下启用 `Secure`。
- Refresh Token 只保存 SHA-256 哈希，刷新时执行轮换；旧 Token 立即失效。
- 本示例使用内存数据结构，不能用于多实例部署或持久化用户数据。
- 生产环境还需要登录/注册限流、邮箱验证、密码重置、CSRF 防护评估、密钥管理、日志脱敏和安全监控。

更完整的流程说明见 [docs/auth-flow.md](docs/auth-flow.md)。
