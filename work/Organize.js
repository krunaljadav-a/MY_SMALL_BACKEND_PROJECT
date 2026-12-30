const fs = require("fs");
const path = require("path");
const readline = require("readline");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const categories = {
    Images: [".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"],
    Videos: [".mp4", ".mkv", ".avi", ".mov"],
    Audio: [".mp3", ".wav", ".flac", ".m4a"],
    Documents: [".pdf", ".docx", ".doc", ".txt", ".xlsx", ".pptx"],
    Code: [".js", ".jsx", ".ts", ".tsx", ".py", ".java", ".c", ".cpp", ".html", ".css"],
    Archives: [".zip", ".rar", ".7z"]
};

function getCategory(filename) {
    const ext = path.extname(filename).toLowerCase();

    for (const [category, extensions] of Object.entries(categories)) {
        if (extensions.includes(ext)) {
            return category;
        }
    }

    return "Others";
}

function getUniquePath(folder, filename) {
    const ext = path.extname(filename);
    const name = path.basename(filename, ext);

    let destination = path.join(folder, filename);
    let count = 1;

    while (fs.existsSync(destination)) {
        destination = path.join(folder, `${name}_${count}${ext}`);
        count++;
    }

    return destination;
}

rl.question("Folder path enter karo: ", (input) => {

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
    });

    const plan = [];

    for (const file of files) {

        // Existing folders ko skip karo
        if (!file.isFile()) continue;

        const category = getCategory(file.name);

        plan.push({
            name: file.name,
            category: category
        });
    }

    console.log("\n--- ORGANIZATION PREVIEW ---");

    for (const file of plan) {
        console.log(`${file.name} -> ${file.category}`);
    }

    console.log(`\nTotal files: ${plan.length}`);

    rl.question("\nOrganize karna hai? (yes/no): ", (answer) => {

        if (answer.trim().toLowerCase() !== "yes") {
            console.log("Cancelled. No changes made.");
            rl.close();
            return;
        }

        const outputFolder = path.join(
            folderPath,
            "Organized_Files"
        );

        try {
            fs.mkdirSync(outputFolder, { recursive: true });

            for (const file of plan) {

                const source = path.join(folderPath, file.name);

                const categoryFolder = path.join(
                    outputFolder,
                    file.category
                );

                fs.mkdirSync(categoryFolder, { recursive: true });

                const destination = getUniquePath(
                    categoryFolder,
                    file.name
                );

                fs.copyFileSync(
                    source,
                    destination,
                    fs.constants.COPYFILE_EXCL
                );

                console.log(`Copied: ${file.name}`);
            }

            console.log("\nOrganization completed!");
            console.log("Original files are untouched.");

        } catch (error) {
            console.log("Error:", error.message);
        }

        rl.close();
    });
});