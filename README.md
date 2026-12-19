# VibeBlocks

**[Play VibeBlocks now](https://vibeblocks.phasslefy.ai/)**

A small, shared block town that runs in the browser. Explore in third person with your own animated avatar, drive through the streets, and build with friends. The town is 64 × 64 blocks and supports up to 16 active connections per world.

## Screenshots

**On foot.** Explore the sunny town in third person, with the original Blender avatar and façades.

![Third-person view of the Vibe Blocks avatar at a sunny street crossing, with a café and cottage](./screenshot-town.png)

**Behind the wheel.** Park the Pink Coupe from the garage, walk up to it, and take it for a drive with touch controls.

![Pink coupé on a sunny Vibe Blocks street, with the mobile joystick, accelerator and brake visible](./screenshot-mobile-drive.png)

## Play

Follow the ring road around the park, market streets and waterfront. The original center remains at the same coordinates, including saved edits.

- Click **Create world**. Use **Share link** to share or copy the invitation link; friends can also enter the six-character code under **Join world**. Each player can have one parked car while connected; cars and avatars are shared with friends in that world.
- **Mobile:** Use the left joystick to walk, drag on the right to look (or tap **Left** / **Right**), and tap **Jump**, **Run**, **Place**, or **Remove**. Tap **Cars** to park a car nearby. Walk up and tap **Get in**. Hold **Accelerate** and use the stick to steer. **Brake** slows you down. **Get out** leaves your car parked so you can walk or get in again.
- **Desktop:** Use WASD or the arrow keys to walk, drag with the mouse (or click the world for pointer lock), and press Space to jump. Use E to get into your nearby parked car or place a block, Q to remove a block, and 1–0 to choose a material. Use Shift to run, C to open the garage, V to change camera, and F to get out of the car. When driving, W/S accelerate or reverse and A/D steer. The on-screen buttons work too.
- Owners can grant or revoke a visitor's building permission from **Friends**. Visitors can explore without build permission.
- Edits are saved to the world automatically. Return from the same browser with **Continue my world** to retain ownership. Clearing that browser's saved data removes its ownership credential.

There is no public room listing, chat, user-entered name, account, or face upload. Friends who have the code can join; share it only with people you want in the world. The owner credential is not part of the invitation.

## How it was built

1. **Make the multiplayer loop work first.** One person creates a world, a friend joins with a six-character code, the owner grants build permission, and both can see a saved edit. That gave us a slice we could test before adding better graphics.
2. **Turn feedback into things you can test.** A hard-to-find join action became its own section. When dragging to turn failed for a player, we added dedicated turn buttons and checked both input methods. When the prototype felt too much like a block builder, the next slice was third-person exploration: see your avatar, choose a car, drive it, and let a friend see it.
3. **Keep the art pipeline separate from the game.** Inspect the editable [Blender scene](./vibe-blocks-town.blend). For a reproducible build, a [Blender Python script](./generate_assets.py) recreates the procedural models and exports optimized mesh JSON, and a [packer](./pack-models.mjs) combines the browser meshes as `models.json`. WebGL renders them with no CDN assets. The avatar mesh keeps limb ranges and pivots, so WebGL can swing opposing arms and legs based on actual distance travelled and settle naturally at rest. The same Cloudflare Worker and D1 tables keep invitations, ownership and edits; the new visuals don't require a new world database.

![Blender showroom render of the cottage, café, three original cars, avatar, tree and lamp](./screenshot-blender.png)

*Original Blender assets. Compare the showroom render with the in-game screenshots above to see the same meshes in WebGL.*

**Try this in a workshop:** Pick one change a player can verify, for example “a friend on a phone can turn even if dragging fails.” Write down the expected on-screen result first, implement just that slice, then ask a second person to try it without a walkthrough.

## Architecture: build time vs. runtime

```mermaid
flowchart TB
    subgraph BUILD["Build time · local workspace"]
        GEN["Blender Python · regenerate and export"]
        SCENE["Editable .blend · authoring and inspection"]
        MESH["Optimized game-meshes JSON"]
        PACK["Node mesh packer · models.json"]
        SOURCE["Game JS, HTML, CSS and Worker template"]
        BUNDLE["Node build · Cloudflare Pages bundle"]
        GEN --> SCENE
        GEN --> MESH --> PACK --> BUNDLE
        SOURCE --> BUNDLE
    end
    subgraph RUN["Runtime · browser and Cloudflare"]
        WORKER["Pages Worker · serves the game and runs the API"]
        OWNER["Owner browser · JS and WebGL"]
        GUEST["Friend browser · JS and WebGL"]
        DB[("D1 · worlds, edits, permissions and player state")]
        OWNER <-->|"Game assets and HTTPS API"| WORKER
        GUEST <-->|"Game assets and HTTPS API"| WORKER
        WORKER <-->|"Read and write state"| DB
    end
    BUNDLE -->|"Deploy"| WORKER
```

Blender isn't needed to run the game. Both browsers render locally; the Worker serves the same meshes to each and is the only component that talks to D1.

## Multiplayer: from invitation to saved edit

```mermaid
sequenceDiagram
    participant O as Owner browser
    participant G as Friend browser
    participant W as Pages Worker
    participant D as D1
    O->>W: Create world
    W->>D: Save world and register owner
    W-->>O: Return six-character code and private owner credential
    O-->>G: Share code or invitation link, not the credential
    G->>W: Join with world code
    W->>D: Read saved world and register visitor
    W-->>G: World state and visitor session
    Note over G: Can explore, cannot edit blocks
    O->>W: Grant this visitor build permission
    W->>D: Store permission for the active visitor
    G->>W: Sync
    W-->>G: Build permission enabled
    G->>W: Place or remove a block
    W->>D: Check permission, save edit and increment revision
    D-->>W: Confirm write
    W-->>G: Return confirmed state
    O->>W: Next sync
    W->>D: Read current revision and edits
    W-->>O: Apply updated edits
    G->>W: Rejoin later with the same world code
    W->>D: Read stored world state
    W-->>G: Load saved edits
```

Clients sync by polling, not by opening a connection to one another. Build permission is attached to the active visitor session; saved edits belong to the world.

## Build and verify

Use Node.js 24+. No dependency installation is needed for the build or the integration tests.

```sh
npm run build
npm test
```

The included integration test uses in-memory SQLite with a D1-compatible interface to check world isolation, persistence, invitations, player poses, and owner/visitor permissions. Separately, we exercised a desktop browser and an emulated touch browser together in local Chromium: create and join, move and turn, grant build rights, place and remove a block, watch local and remote avatar gait settle at rest, then park the Pink Coupe, walk up, get in, drive, and get out. This wasn't a physical-device Safari or a load test.

The build emits `dist/_worker.js`, `dist/_routes.json` and `dist/index.html`. Use the generated `dist/` directory for a Cloudflare Pages advanced-mode deploy. Bind a dedicated D1 as `VIBEBLOCKS_DB`. Optionally set a secret `VIBEBLOCKS_CREATE_KEY` to restrict world creation while still letting invitees join via their code. Keep all credentials out of Git. The Worker creates its tables lazily.

## Rebuild the 3D assets

To regenerate the meshes with Blender 4.3 or later and package them into `models.json`, run the commands below in a working copy. The script regenerates the `.blend` file from code; it does not export manual edits made to an existing scene. The `--walk-rig` flag groups the original mesh triangles and exports limb pivots for the browser.

```sh
blender -b -t 4 --python generate_assets.py -- --output . --pink-hatchback --walk-rig
node pack-models.mjs game-meshes
npm run build
```

The game uses WebGL and no third-party CDN assets. The browser build does not require Blender. Existing world IDs, invite codes, ownership keys and saved edits use the same D1 tables; the generated streetscape has been redesigned.
