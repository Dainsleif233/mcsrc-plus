import { describe, expect, it } from "vitest";
import { buildPatch, sourcePathOf } from "./Patch";
import type { ClassFilePath } from "../utils/Names";

describe("buildPatch", () => {
    it("writes git-style hunks for modified, added and deleted classes", () => {
        const patch = buildPatch([
            { path: "a/A.java", state: "modified", oldSource: "class A {\n    int x;\n}\n", newSource: "class A {\n    long x;\n}\n" },
            { path: "B.java", state: "added", oldSource: "", newSource: "class B {}\n" },
            { path: "C.java", state: "deleted", oldSource: "class C {}\n", newSource: "" },
            { path: "D.java", state: "modified", oldSource: "same\n", newSource: "same\n" },
        ]);
        expect(patch).toBe([
            "diff --git a/a/A.java b/a/A.java",
            "--- a/a/A.java",
            "+++ b/a/A.java",
            "@@ -1,3 +1,3 @@",
            " class A {",
            "-    int x;",
            "+    long x;",
            " }",
            "diff --git a/B.java b/B.java",
            "new file mode 100644",
            "--- /dev/null",
            "+++ b/B.java",
            "@@ -0,0 +1 @@",
            "+class B {}",
            "diff --git a/C.java b/C.java",
            "deleted file mode 100644",
            "--- a/C.java",
            "+++ /dev/null",
            "@@ -1 +0,0 @@",
            "-class C {}",
            "",
        ].join("\n"));
    });

    it("maps class files to source paths", () => {
        expect(sourcePathOf("net/minecraft/Foo.class" as ClassFilePath)).toBe("net/minecraft/Foo.java");
    });
});
