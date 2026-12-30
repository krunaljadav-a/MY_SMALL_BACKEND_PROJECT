const fs = require("fs");
const path = require("path");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = (question) =>
    new Promise(resolve => rl.question(question, resolve));

const categories = {
    PPT: [".ppt", ".pptx"],
    PDF: [".pdf"],
    TEXT_FILES: [".txt", ".md"],
    IMAGES: [".jpg", ".jpeg", ".png", ".gif", ".webp"],
    VIDEOS: [".mp4", ".mkv", ".mov"],
    AUDIO: [".mp3", ".wav"],
    CODE: [
        ".js", ".jsx", ".ts", ".tsx",
        ".py", ".java", ".c", ".cpp",
        ".html", ".css", ".php", ".sql"
    ],
    ARCHIVES: [".zip", ".rar", ".7z"]
};

function getCategory(filename) {
    if (/^[ABC]\d+\.(js|py|java|c|cpp)$/i.test(filename)) {
        return "LABS";
    }

    const ext = path.extname(filename).toLowerCase();

    for (const [category, extensions] of Object.entries(categories)) {
        if (extensions.includes(ext)) {
            return category;
        }
    }

    return "OTHERS";
}

function uniquePath(destination) {
    if (!fs.existsSync(destination)) {
        return destination;
    }

    const folder = path.dirname(destination);
    const ext = path.extname(destination);
    const name = path.basename(destination, ext);

    let i = 1;
    let newPath;

    do {
        newPath = path.join(folder, `${name}_${i}${ext}`);
        i++;
    } while (fs.existsSync(newPath));

    return newPath;
}

async function main() {
    console.log("\n===== AUTO FOLDER ORGANIZER =====");

    const input = await ask("\nFolder path enter karo: ");

    const folderPath = path.resolve(
        input.trim().replace(/^["']|["']$/g, "")
    );

    if (!fs.existsSync(folderPath) ||
        !fs.statSync(folderPath).isDirectory()) {
        console.log("Invalid folder path!");
        rl.close();
        return;
    }

    const files = fs.readdirSync(folderPath, {
        withFileTypes: true
    }).filter(item => item.isFile());

    const plan = [];

    for (const file of files) {
        const source = path.join(folderPath, file.name);

        // Organizer itself skip
        if (path.resolve(source) === path.resolve(__filename)) {
            continue;
        }

        // Important configuration files skip
        if ([
            "package.json",
            "package-lock.json",
            ".gitignore",
            ".env",
            "config.json"
        ].includes(file.name.toLowerCase())) {
            continue;
        }

        const category = getCategory(file.name);

        plan.push({
            source,
            destination: path.join(
                folderPath,
                category,
                file.name
            )
        });
    }

    if (plan.length === 0) {
        console.log("No files to organize.");
        rl.close();
        return;
    }

    console.log("\n===== PREVIEW =====");

    for (const item of plan) {
        console.log(
            `${path.basename(item.source)} -> ${path.basename(path.dirname(item.destination))}/`
        );
    }

    const confirm = await ask("\nOrganize? (yes/no): ");

    if (confirm.trim().toLowerCase() !== "yes") {
        console.log("Cancelled.");
        rl.close();
        return;
    }

    let moved = 0;

    for (const item of plan) {
        try {
            fs.mkdirSync(path.dirname(item.destination), {
                recursive: true
            });

            const destination = uniquePath(item.destination);

            fs.renameSync(item.source, destination);

            console.log(`Moved: ${path.basename(item.source)}`);
            moved++;
        } catch (error) {
            console.log(`Failed: ${error.message}`);
        }
    }

    console.log(`\nCompleted! ${moved} files organized.`);
    rl.close();
}

main().catch(error => {
    console.log("Error:", error.message);
    rl.close();
});