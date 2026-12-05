const fs = require("fs");
const path = require("path");
const hre = require("hardhat");

async function main() {
  const Escrow = await hre.ethers.getContractFactory("Escrow");
  const escrow = await Escrow.deploy();
  await escrow.waitForDeployment();

  const address = await escrow.getAddress();
  console.log("Escrow deployed to:", address);

  const artifact = await hre.artifacts.readArtifact("Escrow");
  const outputDir = path.join(__dirname, "..", "frontend", "src");
  fs.mkdirSync(outputDir, { recursive: true });

  const outputPath = path.join(outputDir, "contract.json");
  const contractData = {
    address,
    abi: artifact.abi,
  };

  fs.writeFileSync(outputPath, JSON.stringify(contractData, null, 2) + "\n");
  console.log("Contract address and ABI written to:", outputPath);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
