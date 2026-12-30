const fs = require("fs");
const path = require("path");
const os = require("os");
const readline = require("readline");
const { execFileSync } = require("child_process");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = (question) =>
    new Promise(resolve => rl.question(question, resolve));

// Windows par gh.exe directly use karo
const GH = process.platform === "win32" ? "gh.exe" : "gh";

function run(command, args, cwd) {
    execFileSync(command, args, {
        cwd,
        stdio: "inherit",
        shell: false
    });
}

function output(command, args, cwd) {
    return execFileSync(command, args, {
        cwd,
        encoding: "utf8",
        shell: false
    }).trim();
}

const skipNames = new Set([
    ".git",
    ".github",
    "node_modules",
    ".env",
    ".env.local",
    "config.json",
    "organizer-config.json",
    "dist",
    "build",
    "Duplicates_Quarantine",
    "Organized_Files"
]);

function shouldSkip(name) {
    return skipNames.has(name) ||
        skipNames.has(name.toLowerCase());
}

function copyFiles(source, destination, stats) {
    const info = fs.lstatSync(source);

    if (info.isSymbolicLink()) {
        stats.skipped++;
        return;
    }

    if (shouldSkip(path.basename(source))) {
        stats.skipped++;
        return;
    }

    if (info.isDirectory()) {
        fs.mkdirSync(destination, { recursive: true });

        for (const name of fs.readdirSync(source)) {
            copyFiles(
                path.join(source, name),
                path.join(destination, name),
                stats
            );
        }

        return;
    }

    if (!info.isFile()) {
        stats.skipped++;
        return;
    }

    if (fs.existsSync(destination)) {
        console.log("Skipped (already exists):", destination);
        stats.skipped++;
        return;
    }

    fs.mkdirSync(path.dirname(destination), {
        recursive: true
    });

    fs.copyFileSync(
        source,
        destination,
        fs.constants.COPYFILE_EXCL
    );

    console.log("Added:", path.basename(source));
    stats.copied++;
}

async function selectRepository() {
    console.log("\n===== REPOSITORY SELECTION =====");
    console.log("1. Existing Repository");
    console.log("2. Create New Repository");
    console.log("3. Exit");

    const choice = (await ask("\nEnter choice: ")).trim();

    if (choice === "1") {
        const repos = JSON.parse(output(GH, [
            "repo",
            "list",
            "--limit",
            "100",
            "--json",
            "nameWithOwner"
        ]));

        console.log("\n===== YOUR REPOSITORIES =====");

        repos.forEach((repo, index) => {
            console.log(
                `${index + 1}. ${repo.nameWithOwner}`
            );
        });

        console.log("0. Enter repository manually");

        const input = (await ask(
            "\nSelect repository number: "
        )).trim();

        if (!/^\d+$/.test(input)) {
            throw new Error("Invalid repository number!");
        }

        const selected = Number(input);

        if (selected === 0) {
            const repo = (await ask(
                "Enter OWNER/REPOSITORY: "
            )).trim();

            if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
                throw new Error("Invalid repository!");
            }

            return repo;
        }

        if (selected < 1 || selected > repos.length) {
            throw new Error("Invalid repository selection!");
        }

        return repos[selected - 1].nameWithOwner;
    }

    if (choice === "2") {
        const name = (await ask(
            "New repository name: "
        )).trim();

        if (!/^[\w.-]+$/.test(name)) {
            throw new Error("Invalid repository name!");
        }

        console.log("\n1. Public");
        console.log("2. Private");

        const visibility = (await ask(
            "Select visibility: "
        )).trim();

        if (!["1", "2"].includes(visibility)) {
            throw new Error("Invalid visibility!");
        }

        const flag = visibility === "1"
            ? "--public"
            : "--private";

        console.log("\nCreating repository...");

        run(GH, [
            "repo",
            "create",
            name,
            flag
        ]);

        const username = output(GH, [
            "api",
            "user",
            "--jq",
            ".login"
        ]);

        return `${username}/${name}`;
    }

    if (choice === "3") {
        return null;
    }

    throw new Error("Invalid choice!");
}

async function selectSource() {
    console.log("\n===== UPLOAD TYPE =====");
    console.log("1. Single File");
    console.log("2. Complete Folder");

    const choice = (await ask(
        "\nEnter choice: "
    )).trim();

    if (!["1", "2"].includes(choice)) {
        throw new Error("Invalid upload type!");
    }

    const input = await ask(
        choice === "1"
            ? "Enter file path: "
            : "Enter folder path: "
    );

    const source = path.resolve(
        input.trim().replace(/^["']|["']$/g, "")
    );

    if (!fs.existsSync(source)) {
        throw new Error("Path does not exist!");
    }

    const info = fs.lstatSync(source);

    if (info.isSymbolicLink()) {
        throw new Error("Symbolic links are not supported.");
    }

    if (choice === "1" && !info.isFile()) {
        throw new Error("Please select a file!");
    }

    if (choice === "2" && !info.isDirectory()) {
        throw new Error("Please select a folder!");
    }

    return { source, type: choice };
}

async function main() {
    let tempDir;

    try {
        console.log("\n===== GITHUB AUTO UPLOADER v2.0 =====");

        // Check Git and GitHub CLI
        output("git", ["--version"]);
        output(GH, ["--version"]);
        output(GH, ["auth", "status"]);

        const repo = await selectRepository();

        if (!repo) {
            console.log("Goodbye!");
            return;
        }

        const { source, type } = await selectSource();

        const input = await ask(
            "\nGitHub destination folder (Enter = root): "
        );

        const folderName = input.trim();

        if (
            folderName &&
            (
                folderName === "." ||
                folderName === ".." ||
                !/^[\w .()-]+$/.test(folderName)
            )
        ) {
            throw new Error("Invalid destination folder name!");
        }

        tempDir = fs.mkdtempSync(
            path.join(os.tmpdir(), "github-upload-")
        );

        const clonePath = path.join(tempDir, "repo");

        console.log("\nCloning GitHub repository...");

        run(GH, [
            "repo",
            "clone",
            repo,
            clonePath
        ]);

        const destinationRoot = folderName
            ? path.join(clonePath, folderName)
            : clonePath;

        // Folder upload keeps original folder name
        const destination = type === "1"
            ? path.join(
                destinationRoot,
                path.basename(source)
            )
            : path.join(
                destinationRoot,
                path.basename(source)
            );

        const stats = {
            copied: 0,
            skipped: 0
        };

        copyFiles(source, destination, stats);

        console.log("\n===== UPLOAD PREVIEW =====");
        console.log("Repository:", repo);
        console.log("Source:", source);
        console.log("Destination:", path.relative(clonePath, destination));
        console.log("New files:", stats.copied);
        console.log("Skipped:", stats.skipped);

        if (stats.copied === 0) {
            console.log("\nNo new files to upload.");
            return;
        }

        const confirm = (await ask(
            "\nUpload to GitHub? (yes/no): "
        )).trim().toLowerCase();

        if (confirm !== "yes") {
            console.log("Upload cancelled.");
            return;
        }

        run("git", [
            "add",
            "--",
            path.relative(clonePath, destination)
        ], clonePath);

        const changes = output("git", [
            "status",
            "--porcelain"
        ], clonePath);

        if (!changes) {
            console.log("No changes to commit.");
            return;
        }

        run("git", [
            "commit",
            "-m",
            `Upload ${path.basename(source)}`
        ], clonePath);

        run("git", [
            "push",
            "origin",
            "HEAD"
        ], clonePath);

        console.log("\nUPLOAD SUCCESSFUL!");
        console.log(`Repository: https://github.com/${repo}`);

    } catch (error) {
        console.log("\nERROR:", error.message);
        console.log("Original files remain untouched.");
    } finally {
        if (tempDir) {
            try {
                fs.rmSync(tempDir, {
                    recursive: true,
                    force: true
                });
            } catch (error) {
                console.log(
                    "Temporary cleanup failed:",
                    error.message
                );
            }
        }

        rl.close();
    }
}

main();