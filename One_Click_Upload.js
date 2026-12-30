const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFileSync } = require("child_process");

// YOUR SETTINGS
const SOURCE = String.raw`C:\Users\asus\OneDrive\SEM_4\Backend programing\Small_Projects`;

const REPO = "krunaljadav-a/MY_SMALL_BACKEND_PROJECT";

const DESTINATION = "Small_Projects";

// Files/folders that should not be uploaded
const SKIP = new Set([
    ".git",
    "node_modules",
    ".env",
    ".env.local",
    "config.json",
    "organizer-config.json",
    "Duplicates_Quarantine",
    "Organized_Files"
]);

function run(command, args, cwd) {
    return execFileSync(command, args, {
        cwd,
        stdio: "inherit",
        shell: false
    });
}

function copyFiles(source, destination) {
    const info = fs.lstatSync(source);

    if (info.isSymbolicLink()) return;

    if (SKIP.has(path.basename(source))) return;

    if (info.isDirectory()) {
        fs.mkdirSync(destination, { recursive: true });

        for (const name of fs.readdirSync(source)) {
            copyFiles(
                path.join(source, name),
                path.join(destination, name)
            );
        }

        return;
    }

    if (!info.isFile()) return;

    fs.mkdirSync(path.dirname(destination), {
        recursive: true
    });

    // New and modified files are copied
    fs.copyFileSync(source, destination);
}

function main() {
    let tempDir;

    try {
        if (!fs.existsSync(SOURCE)) {
            throw new Error("Source folder not found!");
        }

        tempDir = fs.mkdtempSync(
            path.join(os.tmpdir(), "one-click-github-")
        );

        const clonePath = path.join(tempDir, "repo");

        console.log("\nConnecting to GitHub...");

        run("gh.exe", [
            "repo",
            "clone",
            REPO,
            clonePath
        ]);

        const destination = path.join(
            clonePath,
            DESTINATION
        );

        console.log("\nCopying files...");

        copyFiles(SOURCE, destination);

        run("git", [
            "add",
            "--",
            DESTINATION
        ], clonePath);

        const changes = execFileSync("git", [
            "diff",
            "--cached",
            "--quiet"
        ], {
            cwd: clonePath,
            stdio: "ignore",
            shell: false
        });

    } catch (error) {
        // git diff --quiet returns 1 when changes exist.
        // This is handled by the corrected workflow below.
        if (error.status !== 1) {
            console.error("Error:", error.message);
        }
    } finally {
        if (tempDir) {
            fs.rmSync(tempDir, {
                recursive: true,
                force: true
            });
        }
    }
}function main() {
    let tempDir;

    try {
        if (!fs.existsSync(SOURCE) ||
            !fs.statSync(SOURCE).isDirectory()) {
            throw new Error("Source folder not found!");
        }

        tempDir = fs.mkdtempSync(
            path.join(os.tmpdir(), "one-click-github-")
        );

        const clonePath = path.join(tempDir, "repo");

        console.log("\nConnecting to GitHub...");

        run("gh.exe", [
            "repo", "clone", REPO, clonePath
        ]);

        const destination = path.join(
            clonePath,
            DESTINATION
        );

        console.log("\nCopying files...");

        copyFiles(SOURCE, destination);

        run("git", [
            "add", "--", DESTINATION
        ], clonePath);

        let hasChanges = false;

        try {
            execFileSync("git", [
                "diff", "--cached", "--quiet"
            ], {
                cwd: clonePath,
                stdio: "ignore"
            });
        } catch (error) {
            if (error.status === 1) {
                hasChanges = true;
            } else {
                throw error;
            }
        }

        if (!hasChanges) {
            console.log("\nEverything is already up to date!");
            return;
        }

        console.log("\nUploading changes...");

        run("git", [
            "commit",
            "-m",
            "One-click project update"
        ], clonePath);

        run("git", [
            "push",
            "origin",
            "HEAD"
        ], clonePath);

        console.log("\nSUCCESS! Files uploaded to GitHub.");

    } catch (error) {
        console.error("\nUPLOAD FAILED:", error.message);
        process.exitCode = 1;
    } finally {
        if (tempDir) {
            try {
                fs.rmSync(tempDir, {
                    recursive: true,
                    force: true
                });
            } catch (error) {
                console.log("Temporary cleanup failed:", error.message);
            }
        }
    }
}

main();