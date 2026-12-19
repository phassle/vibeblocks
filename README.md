# Vibe Blocks

A small, shared block town that runs in the browser. Walk in first person, pick an avatar color and hat, and build with friends. The stage-one town is 32 × 32 blocks and supports up to 16 active connections per world.

## Play

- Click **Skapa värld**. Use **Kod** to copy the invitation link; friends can also enter the six-character code under **Gå med**.
- **Mobile:** Use the left joystick to walk, drag across the world to look, and tap **Hoppa**, **Placera**, or **Ta bort**.
- **Desktop:** Use WASD or the arrow keys to walk, drag with the mouse (or click the world for pointer lock), and press Space to jump. Use E to place a block, Q to remove one, and 1–0 to choose a material. The on-screen buttons work too.
- Owners can grant or revoke a visitor's building permission from **Vänner**. Visitors can explore without build permission.
- Edits are saved to the world automatically. Return from the same browser with **Fortsätt min värld** to retain ownership. Clearing that browser's saved data removes its ownership credential.

There is no public room listing, chat, user-entered name, account, or face upload. Friends who have the code can join; share it only with people you want in the world. The owner credential is not part of the invitation.

## Build and test

Use Node.js 24+. No dependency installation is needed for the build or the integration tests.

```sh
npm run build
npm test
```

The test uses SQLite in memory under a D1-compatible interface and exercises isolation, persistence, avatars, invitations and owner/visitor permissions.

The build emits `dist/_worker.js`, `dist/_routes.json` and `dist/index.html`. Use the generated `dist/` directory for a Cloudflare Pages advanced-mode deploy. Bind a dedicated D1 as `VIBEBLOCKS_DB`. Optionally set a secret `VIBEBLOCKS_CREATE_KEY` to restrict world creation while still letting invitees join via their code. Keep all credentials out of Git. The Worker creates its tables lazily.

The game uses WebGL and original procedural visual assets. Nothing is loaded from third-party CDNs.
