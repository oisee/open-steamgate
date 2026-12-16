import {expect} from "chai";
import {createHash} from "node:crypto";
import {chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createRequire} from "node:module";

const require = createRequire(import.meta.url);
const v = require("../editors/vscode/vsp-install.js");

describe("vscode: the vsp the extension installs", () => {
  let dir;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "osd-vsp-")); });
  afterEach(() => rmSync(dir, {recursive: true, force: true}));

  it("is the commit CI's ADT lifecycle builds", () => {
    expect(readFileSync(".github/ci/vsp.ref", "utf8").trim()).to.equal(v.RELEASE.commit);
    expect(v.RELEASE.tag).to.match(/^v\d+\.\d+\.\d+$/);
    for (const key of ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64", "win32-x64", "win32-arm64"]) {
      expect(v.RELEASE.assets[key].sha256, key).to.match(/^[0-9a-f]{64}$/);
    }
  });

  it("reads vsp's own version line and compares it", () => {
    expect(v.parseVersion("vsp version v2.61.0-5-g2a47b87 (commit: 2a47b87)")).to.deep.equal([2, 61, 0]);
    expect(v.parseVersion("nonsense")).to.equal(undefined);
    expect(v.atLeast([2, 62, 1], [2, 62, 1])).to.equal(true);
    expect(v.atLeast([2, 63, 0], [2, 62, 1])).to.equal(true);
    expect(v.atLeast([2, 61, 9], [2, 62, 1])).to.equal(false);
  });

  it("takes the setting, then its own copy, then PATH only if new enough", () => {
    const old = join(dir, "old-vsp");
    writeFileSync(old, "");
    const findOnPath = () => old;
    expect(v.chooseVsp({configured: "/my/vsp", storageDir: dir, findOnPath})).to.deep.equal({command: "/my/vsp", source: "setting"});
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => [2, 61, 0]})).to.deep.equal({missing: "too old", found: old, version: "v2.61.0"});
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => [9, 0, 0]})).to.deep.equal({command: old, source: "path"});
    expect(v.chooseVsp({storageDir: dir, findOnPath: () => undefined})).to.deep.equal({missing: "absent"});
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => undefined})).to.deep.equal({missing: "no version", found: old});
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => "pending"})).to.deep.equal({pending: true, found: old});
    const own = v.installedPath(dir);
    require("node:fs").mkdirSync(join(own, ".."), {recursive: true});
    writeFileSync(own, "");                // truncated: not taken
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => [2, 61, 0]}).missing).to.equal("too old");
    writeFileSync(own, Buffer.alloc(v.assetFor().size));
    expect(v.chooseVsp({storageDir: dir, findOnPath, version: () => [2, 61, 0]})).to.deep.equal({command: own, source: "installed"});
  });

  it("installs only bytes whose sha256 is the pinned one", async () => {
    const asset = v.assetFor("linux", "x64");
    const bytes = Buffer.from("not vsp");
    const fetchImpl = async (url) => {
      expect(url).to.equal(`https://github.com/${v.RELEASE.repository}/releases/download/${v.RELEASE.tag}/${asset.name}`);
      return {ok: true, status: 200, arrayBuffer: async () => bytes};
    };
    let error;
    try { await v.installVsp(dir, {fetchImpl, platform: "linux", arch: "x64"}); } catch (e) { error = e; }
    expect(error.message).to.match(/sha256 .* expected .*; not installed/);
    expect(existsSync(v.installedPath(dir, "linux"))).to.equal(false);
  });

  it("puts a matching binary in place, executable", async () => {
    const bytes = Buffer.from("#!/bin/sh\necho vsp version v2.62.1\n");
    const asset = v.assetFor("linux", "x64");
    const saved = asset.sha256;
    asset.sha256 = createHash("sha256").update(bytes).digest("hex");
    try {
      const target = await v.installVsp(dir, {fetchImpl: async () => ({ok: true, status: 200, arrayBuffer: async () => bytes}), platform: "linux", arch: "x64"});
      expect(target).to.equal(v.installedPath(dir, "linux"));
      expect(readFileSync(target, "utf8")).to.equal(bytes.toString());
      if (process.platform !== "win32") expect(statSync(target).mode & 0o111).to.not.equal(0);
    } finally { asset.sha256 = saved; }
  });

  it("asks --version without blocking, and says when it knows", async () => {
    const fake = join(dir, "vsp-fake");
    writeFileSync(fake, "#!/bin/sh\necho vsp version v2.62.1-3-gabc\n");
    chmodSync(fake, 0o755);
    if (process.platform === "win32") return;
    let known;
    const done = new Promise((resolve) => { known = resolve; });
    expect(v.versionOf(fake, known)).to.equal("pending");
    await done;
    expect(v.versionOf(fake)).to.deep.equal([2, 62, 1]);
  });

  it("does not download again what is installed", async () => {
    const own = v.installedPath(dir, "linux");
    require("node:fs").mkdirSync(join(own, ".."), {recursive: true});
    writeFileSync(own, Buffer.alloc(v.assetFor("linux", "x64").size));
    const target = await v.installVsp(dir, {platform: "linux", arch: "x64", fetchImpl: async () => { throw Error("no download expected"); }});
    expect(target).to.equal(own);
  });

  it("refuses a platform the release has no binary for", async () => {
    let error;
    try { await v.installVsp(dir, {platform: "aix", arch: "ppc64"}); } catch (e) { error = e; }
    expect(error.message).to.match(/no binary for aix-ppc64/);
  });
});
