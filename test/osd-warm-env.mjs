import {expect} from "chai";
import {compilerEnv} from "../tools/osd-warm-env.mjs";

describe("warm compiler: the child's environment", () => {
  it("keeps how the binary starts, so a warm worker under VS Code runs as Node (#850)", () => {
    expect(compilerEnv({ELECTRON_RUN_AS_NODE: "1", PATH: "/bin"})).to.deep.equal({ELECTRON_RUN_AS_NODE: "1", PATH: "/bin"});
  });

  it("still drops credentials", () => {
    expect(compilerEnv({OSD_ADT_TOKEN: "t", GH_TOKEN: "g", PATH: "/bin"})).to.deep.equal({PATH: "/bin"});
  });
});
