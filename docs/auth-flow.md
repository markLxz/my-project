# Authentication：组件、请求流程与凭证管理

## 1. 组件职责

| 文件/组件 | 职责 |
| --- | --- |
| `src/server.js` | Express 入口；注册路由、中间件、Cookie 和受保护接口 |
| `src/auth.js` | bcrypt 密码哈希/校验；签发和验证 JWT Access Token |
| `src/token.js` | 生成高熵 Refresh Token、保存其哈希、一次性消费和撤销 |
| `src/api.js` | 浏览器端请求封装；添加 Bearer Token，并在 401 时尝试刷新 |
| `.env` | 保存服务端密钥和过期时间配置；不应提交到仓库 |

## 2. 注册流程

1. 客户端向 `POST /auth/register` 发送邮箱和密码。
2. 服务端校验输入格式和密码长度。
3. `hashPassword()` 使用 bcrypt 计算密码哈希。
4. 服务端保存用户记录。示例使用内存 Map；生产环境应保存到数据库。
5. 响应只返回用户 ID 和邮箱，不返回密码或密码哈希。

密码是用户的长期认证凭证。服务端不应以明文或可逆加密形式保存密码。

## 3. 登录流程

1. 客户端向 `POST /auth/login` 发送邮箱和密码。
2. 服务端查找用户，并通过 `verifyPassword()` 比较输入密码与数据库中的 bcrypt 哈希。
3. 验证成功后，`createAccessToken()` 签发短期 JWT。JWT 中包含用户 ID（`sub`）和邮箱。
4. 服务端生成随机 Refresh Token，只在内存中保存它的 SHA-256 哈希。
5. Access Token 在 JSON 响应体中返回；Refresh Token 放入 HttpOnly Cookie。
6. 浏览器 JavaScript 可以读取 Access Token，但不能读取 HttpOnly Refresh Token Cookie。

## 4. 访问受保护资源

客户端请求 `GET /me`，请求头格式：

```http
Authorization: Bearer <access-token>
```

Express 的 `requireAuth` 中间件：

1. 从 Authorization 请求头解析 Bearer Token。
2. 使用服务端密钥验证 JWT 签名、算法、issuer 和 audience。
3. 同时由 JWT 库检查过期时间。
4. 验证通过后，把 claims 放入 `req.auth`，再执行路由处理器。
5. 缺失、无效或过期时返回 HTTP 401。

不要只对 JWT 做 Base64 解码就信任其中的数据；必须验证签名和声明。

## 5. 刷新与注销

### 刷新

1. Access Token 过期后，受保护接口返回 401。
2. 客户端调用 `POST /auth/refresh`，浏览器自动携带 Refresh Token Cookie。
3. 服务端计算 Cookie Token 的 SHA-256 哈希，在存储中查找并删除旧记录。
4. 如果 Token 有效，服务端签发新的 Access Token 和新的 Refresh Token。
5. 新 Refresh Token 通过 Set-Cookie 返回，旧 Token 不能再次使用。

### 注销

客户端调用 `POST /auth/logout`。服务端撤销当前 Refresh Token，并清除 Cookie。由于 Access Token 是自包含 JWT，在它过期前通常仍可被接受；生产系统若要求立即撤销 Access Token，需要引入 Token 黑名单、会话版本或短期凭证等机制。

## 6. 凭证与 Token 的区别

| 项目 | 密码 | Access Token | Refresh Token |
| --- | --- | --- | --- |
| 用途 | 证明用户身份（登录时） | 访问受保护 API | 获取新的 Access Token |
| 生命周期 | 长期，直到用户修改 | 短期（示例默认 15 分钟） | 较长（示例默认 7 天） |
| 客户端传输 | 登录/注册请求体 | Authorization Bearer 头 | HttpOnly Cookie |
| 服务端保存 | bcrypt 哈希 | 通常不保存完整 JWT | 示例只保存 SHA-256 哈希 |
| 主要风险 | 泄露导致账号被接管 | 泄露期间可冒用访问 | 泄露可能延长会话 |

## 7. 生产环境注意事项

- 全站使用 HTTPS；生产 Cookie 必须启用 Secure。
- 使用数据库和事务/原子操作保存用户及 Refresh Token 状态。
- 对登录、注册、刷新接口增加限流和异常监控。
- 评估 CSRF 风险。HttpOnly 不等于自动免疫 CSRF；SameSite、Origin 校验和 CSRF Token 应结合部署方式设计。
- Refresh Token 轮换时检测旧 Token 重放，并按会话撤销相关 Token。
- 使用密钥管理服务或环境注入管理 JWT 密钥，定期轮换并避免日志输出凭证。
- 对密码重置、邮箱验证、多因素认证和账号锁定制定完整策略。
- 示例没有实现跨站前端 CORS 配置；若前后端分域，必须明确允许的 Origin，不能在启用凭证时使用通配符 `*`。
