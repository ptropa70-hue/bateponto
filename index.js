// ================= IMPORTS =================
const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle
} = require("discord.js");

const { QuickDB } = require("quick.db");
const express = require("express");
const fs = require("fs");
const config = require("./config.json");

// ================= CLIENT =================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers
  ]
});

// ================= DATABASE =================
const db = new QuickDB();

// ================= EXPRESS =================
const app = express();
app.get("/", (req, res) => res.send("Bot Online"));
app.listen(process.env.PORT || 3000);

// ================= READY =================
client.once("ready", () => {
  console.log(`✅ Bot online como ${client.user.tag}`);
});

// ================= INTERACTIONS =================
client.on("interactionCreate", async (interaction) => {

  try {

    // ================= SLASH =================
    if (interaction.isChatInputCommand()) {

      // ===== PAINEL =====
      if (interaction.commandName === "painel") {

        const embed = new EmbedBuilder()
          .setTitle("🛡️ SISTEMA DE BATE PONTO")
          .setDescription("Clique abaixo para iniciar ou finalizar seu serviço.")
          .setColor(config.cor || "#00ff88")
          .setFooter({ text: "Sistema desenvolvido por DUHMAL" });

        // 🔥 Só adiciona imagem se for válida
        if (
          config.imagem &&
          typeof config.imagem === "string" &&
          (
            config.imagem.endsWith(".png") ||
            config.imagem.endsWith(".jpg") ||
            config.imagem.endsWith(".jpeg") ||
            config.imagem.endsWith(".webp")
          )
        ) {
          embed.setImage(config.imagem);
        }

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId("iniciar")
            .setLabel("INICIAR SERVIÇO")
            .setStyle(ButtonStyle.Success),

          new ButtonBuilder()
            .setCustomId("finalizar")
            .setLabel("FINALIZAR SERVIÇO")
            .setStyle(ButtonStyle.Danger),

          new ButtonBuilder()
            .setCustomId("rank")
            .setLabel("RANK ATIVIDADE")
            .setStyle(ButtonStyle.Primary)
        );

        return interaction.reply({
          embeds: [embed],
          components: [row]
        });
      }

      // ===== CONFIG =====
      if (interaction.commandName === "conf") {

        if (!interaction.member.permissions.has("Administrator")) {
          return interaction.reply({
            content: "❌ Você não tem permissão.",
            ephemeral: true
          });
        }

        const tipo = interaction.options.getString("tipo");
        const valor = interaction.options.getString("valor");

        if (tipo === "cor") config.cor = valor;
        if (tipo === "imagem") config.imagem = valor;
        if (tipo === "logs") config.canalLogs = valor;

        fs.writeFileSync("./config.json", JSON.stringify(config, null, 2));

        return interaction.reply({
          content: "✅ Configuração atualizada!",
          ephemeral: true
        });
      }
    }

    // ================= BOTÕES =================
    if (interaction.isButton()) {

      const userId = interaction.user.id;

      // ===== INICIAR =====
      if (interaction.customId === "iniciar") {

        const jaIniciou = await db.get(`servico_${userId}`);
        if (jaIniciou) {
          return interaction.reply({
            content: "⚠️ Você já está em serviço!",
            ephemeral: true
          });
        }

        await db.set(`servico_${userId}`, Date.now());

        return interaction.reply({
          content: "🟢 Serviço iniciado!",
          ephemeral: true
        });
      }

      // ===== FINALIZAR =====
      if (interaction.customId === "finalizar") {

        const inicio = await db.get(`servico_${userId}`);
        if (!inicio) {
          return interaction.reply({
            content: "⚠️ Você não está em serviço!",
            ephemeral: true
          });
        }

        const tempo = Date.now() - inicio;
        const horas = (tempo / 3600000).toFixed(2);

        await db.add(`tempo_${userId}`, parseFloat(horas));
        await db.delete(`servico_${userId}`);

        if (config.canalLogs) {
          const canal = interaction.guild.channels.cache.get(config.canalLogs);
          if (canal) {
            canal.send(`📋 ${interaction.user.tag} trabalhou ${horas}h`);
          }
        }

        return interaction.reply({
          content: `🔴 Serviço finalizado! Total: ${horas}h`,
          ephemeral: true
        });
      }

      // ===== RANK =====
      if (interaction.customId === "rank") {

        const all = await db.all();

        const ranking = all
          .filter(d => d.id.startsWith("tempo_"))
          .map(d => ({
            userId: d.id.replace("tempo_", ""),
            tempo: d.value
          }))
          .sort((a, b) => b.tempo - a.tempo)
          .slice(0, 10);

        if (ranking.length === 0) {
          return interaction.reply({
            content: "📊 Ainda não há registros.",
            ephemeral: true
          });
        }

        let descricao = "";

        for (let i = 0; i < ranking.length; i++) {
          let userTag = "Usuário desconhecido";

          try {
            const user = await client.users.fetch(ranking[i].userId);
            userTag = user.tag;
          } catch {}

          descricao += `**${i + 1}º** - ${userTag} | ${ranking[i].tempo}h\n`;
        }

        const embed = new EmbedBuilder()
          .setTitle("🏆 RANK DE ATIVIDADE")
          .setDescription(descricao)
          .setColor(config.cor || "#00ff88");

        return interaction.reply({
          embeds: [embed],
          ephemeral: true
        });
      }
    }

  } catch (error) {
    console.error("ERRO REAL:", error);

    if (!interaction.replied) {
      interaction.reply({
        content: "❌ Ocorreu um erro inesperado.",
        ephemeral: true
      });
    }
  }
});

// ================= LOGIN =================
client.login(config.token);
