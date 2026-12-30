const fs = require("fs");
const path = require("path");
const os = require("os");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const ask = (q) => new Promise(resolve => rl.question(q, resolve));

const historyFile = path.join(
    os.homedir(),
    ".smart-organizer-v6-history.json"
);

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

const categoryNames = new Set([
    ...Object.keys(categories),
    "LABS",
    "OTHERS"
]);

const protectedNames = new Set([
    ".git", ".github", "node_modules",
    ".venv", "venv", "dist", "build", ".next"
]);

const protectedFiles = new Set([
    "package.json",
    "package-lock.json",
    ".gitignore",
    ".env",
    ".env.local",
    "config.json",
    "organizer-config.json"
]);

const dictionary = {
    programing: "Programming",
    programming: "Programming",
    databse: "Database",
    database: "Database",
    managment: "Management",
    management: "Management",
    netwrk: "Network",
    network: "Network",
    compter: "Computer",
    computer: "Computer",
    pythn: "Python",
    python: "Python",
    practise: "Practice",
    practice: "Practice",
    prctcl: "Practical",
    practical: "Practical",
    dublicate: "Duplicate",
    duplicate: "Duplicate",
    backend: "Backend",
    frontend: "Frontend",
    javascript: "JavaScript",
    javascipt: "JavaScript",
    nodejs: "NodeJS",
    ppt: "PPT",
    pdf: "PDF",
    dsa: "DSA",
    dbms: "DBMS",
    lab: "LAB",
    labs: "LABS",
    js: "JS"
};

// Levenshtein distance
function levenshtein(a, b) {
    const dp = Array.from(
        { length: a.length + 1 },
        () => Array(b.length + 1).fill(0)
    );

    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;

    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1;

            dp[i][j] = Math.min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost
            );
        }
    }

    return dp[a.length][b.length];
}

function closestWord(word) {
    if (dictionary[word]) return dictionary[word];

    let best = null;
    let min = Infinity;

    for (const key of Object.keys(dictionary)) {
        const distance = levenshtein(word, key);

        if (distance < min) {
            min = distance;
            best = dictionary[key];
        }
    }

    // Conservative matching
    if (word.length >= 5 && min <= 1) {
        return best;
    }

    return word.charAt(0).toUpperCase() + word.slice(1);
}

// Standardize any name without extension
function formatBaseName(name) {
    const normalized = name
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .replace(/\s+/g, " ");

    if (!normalized) return name;

    const lab = normalized.match(/^labs?\s*(\d+)$/);

    if (lab) return `LAB_${lab[1]}`;

    return normalized
        .split(" ")
        .map(closestWord)
        .join("_");
}

function formatFolderName(name) {
    const normalized = name
        .toLowerCase()
        .replace(/[_-]+/g, " ")
        .trim();

    const special = {
        "ppt files": "PPT",
        "text files": "TEXT_FILES",
        "small projects": "Small_Projects",
        "backend programing": "Backend_Programming",
        "backend programming": "Backend_Programming"
    };

    return special[normalized] || formatBaseName(name);
}

function formatFileName(filename) {
    // Preserve hidden files and LAB filenames
    if (filename.startsWith(".")) return filename;

    if (/^[ABC]\d+\.(js|py|java|c|cpp)$/i.test(filename)) {
        return filename;
    }

    if (protectedFiles.has(filename.toLowerCase())) {
        return filename;
    }

    const ext = path.extname(filename);
    const base = path.basename(filename, ext);

    return formatBaseName(base) + ext.toLowerCase();
}

function getCategory(filename) {
    if (/^[ABC]\d+\.(js|py|java|c|cpp)$/i.test(filename)) {
        return "LABS";
    }

    const ext = path.extname(filename).toLowerCase();

    for (const [category, extensions] of Object.entries(categories)) {
        if (extensions.includes(ext)) return category;
    }

    return "OTHERS";
}

function isProjectFolder(folder) {
    return [
        ".git",
        "package.json",
        "pyproject.toml",
        "pom.xml",
        "Cargo.toml"
    ].some(name => fs.existsSync(path.join(folder, name)));
}

function uniquePath(destination) {
    if (!fs.existsSync(destination)) return destination;

    const dir = path.dirname(destination);
    const ext = path.extname(destination);
    const base = path.basename(destination, ext);

    let i = 1;
    let candidate;

    do {
        candidate = path.join(dir, `${base}_${i}${ext}`);
        i++;
    } while (fs.existsSync(candidate));

    return candidate;
}

function saveHistory(history) {
    const temp = historyFile + ".tmp";

    fs.writeFileSync(temp, JSON.stringify(history, null, 2));
    fs.renameSync(temp, historyFile);
}

function safeMove(source, destination) {
    if (!fs.existsSync(source)) {
        throw new Error("Source missing");
    }

    if (fs.existsSync(destination)) {
        throw new Error("Destination already exists");
    }

    fs.mkdirSync(path.dirname(destination), {
        recursive: true
    });

    fs.renameSync(source, destination);
}

// Recursive scanning
function scanFolder(root) {
    const files = [];
    const folders = [];
    const warnings = [];

    function scan(current) {
        if (isProjectFolder(current)) {
            warnings.push(`Project contents protected: ${current}`);
            return;
        }

        let entries;

        try {
            entries = fs.readdirSync(current, {
                withFileTypes: true
            });
        } catch (error) {
            warnings.push(error.message);
            return;
        }

        for (const entry of entries) {
            const source = path.join(current, entry.name);
            const lower = entry.name.toLowerCase();

            if (entry.isSymbolicLink()) continue;
            if (protectedNames.has(lower)) continue;

            if (path.resolve(source) === path.resolve(__filename)) {
                continue;
            }

            if (entry.isDirectory()) {
                const newName = formatFolderName(entry.name);

                if (newName !== entry.name) {
                    const destination = path.join(current, newName);

                    if (!fs.existsSync(destination)) {
                        folders.push({ source, destination });
                    } else {
                        warnings.push(
                            `Folder rename conflict: ${destination}`
                        );
                    }
                }

                if (!isProjectFolder(source) &&
                    !categoryNames.has(entry.name.toUpperCase())) {
                    scan(source);
                }

                continue;
            }

            if (!entry.isFile()) continue;
            if (protectedFiles.has(lower)) continue;

            const formattedName = formatFileName(entry.name);
            const category = getCategory(entry.name);

            files.push({
                source,
                destination: path.join(
                    current,
                    category,
                    formattedName
                )
            });
        }
    }

    scan(root);
    return { files, folders, warnings };
}

async function organize() {
    if (fs.existsSync(historyFile)) {
        console.log(
            "Undo history exists. Use Undo before another organization."
        );
        return;
    }

    const input = await ask("\nFolder path: ");

    const root = path.resolve(
        input.trim().replace(/^["']|["']$/g, "")
    );

    if (!fs.existsSync(root) ||
        !fs.statSync(root).isDirectory()) {
        console.log("Invalid folder path!");
        return;
    }

    const plan = scanFolder(root);

    console.log("\n===== FILE PREVIEW =====");

    for (const item of plan.files) {
        console.log(`${item.source}\n  -> ${item.destination}`);
    }

    console.log("\n===== FOLDER RENAME PREVIEW =====");

    for (const item of plan.folders) {
        console.log(`${item.source}\n  -> ${item.destination}`);
    }

    console.log("\nFiles:", plan.files.length);
    console.log("Folder renames:", plan.folders.length);

    if (plan.warnings.length) {
        console.log("\nWarnings:");
        plan.warnings.forEach(w => console.log(w));
    }

    if (!plan.files.length && !plan.folders.length) {
        console.log("No changes needed.");
        return;
    }

    const confirm = await ask("\nApply changes? Type YES: ");

    if (confirm.trim() !== "YES") {
        console.log("Cancelled.");
        return;
    }

    const history = [];
    saveHistory(history);

    let success = 0;
    let failed = 0;

    // Files first
    for (const item of plan.files) {
        try {
            const destination = uniquePath(item.destination);

            safeMove(item.source, destination);

            history.push({
                from: item.source,
                to: destination
            });

            saveHistory(history);

            console.log("Moved:", path.basename(item.source));
            success++;
        } catch (error) {
            console.log("Failed:", error.message);
            failed++;
        }
    }

    // Deepest folders first
    plan.folders.sort(
        (a, b) => b.source.length - a.source.length
    );

    for (const item of plan.folders) {
        try {
            safeMove(item.source, item.destination);

            history.push({
                from: item.source,
                to: item.destination
            });

            saveHistory(history);

            console.log(
                "Renamed:",
                path.basename(item.source),
                "->",
                path.basename(item.destination)
            );

            success++;
        } catch (error) {
            console.log("Rename failed:", error.message);
            failed++;
        }
    }

    console.log("\nCompleted:", success);
    console.log("Failed:", failed);
    console.log("Undo history saved.");
}

async function undo() {
    if (!fs.existsSync(historyFile)) {
        console.log("No undo history found.");
        return;
    }

    let history;

    try {
        history = JSON.parse(
            fs.readFileSync(historyFile, "utf8")
        );

        if (!Array.isArray(history)) {
            throw new Error("Invalid history");
        }
    } catch (error) {
        console.log("Invalid undo history:", error.message);
        return;
    }

    console.log("\nUndo operations:", history.length);

    const confirm = await ask("Undo? Type YES: ");

    if (confirm.trim() !== "YES") return;

    const remaining = [];

    for (const item of [...history].reverse()) {
        try {
            safeMove(item.to, item.from);
            console.log("Restored:", item.from);
        } catch (error) {
            console.log("Undo failed:", error.message);
            remaining.push(item);
        }
    }

    if (remaining.length === 0) {
        fs.unlinkSync(historyFile);
        console.log("Undo completed!");
    } else {
        saveHistory(remaining.reverse());
        console.log("Partial undo. Remaining history saved.");
    }
}

async function main() {
    while (true) {
        console.log("\n===== SMART FILE ORGANIZER v6.0 =====");
        console.log("1. Scan & Organize");
        console.log("2. Undo Last Organization");
        console.log("3. Exit");

        const choice = (await ask("\nChoice: ")).trim();

        try {
            if (choice === "1") {
                await organize();
            } else if (choice === "2") {
                await undo();
            } else if (choice === "3") {
                break;
            } else {
                console.log("Invalid choice!");
            }
        } catch (error) {
            console.log("Error:", error.message);
        }
    }
}

main()
    .catch(console.error)
    .finally(() => rl.close());