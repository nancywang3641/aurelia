// ----------------------------------------------------------------
// [檔案] lobby_doll_lora.js（🧸 不倒翁小人的本機畫法：ComfyUI＋小人 LoRA，一人一張、正側背一次畫好）
//   給誰用：lobby_dress.js 的 genTeam(items, onSheet, { via: 'lora' })（世界門旅人整隊；設置 → 圖片 → 世界門旅人 選「小人 LoRA」）。
//   為什麼一人一張：這顆 LoRA 只學過「一張圖一個人的三面」，四個人擠一張會混在一起、缺側面背面；
//     一人一張 1152×448 在本機約 3 秒，四位連跑跟擠一張一樣快。
//   要有的檔（ComfyUI 的 models 裡，沒有就不給選）：loras/mochidoll/ 那兩顆、Turbo-ANIMA、anima-base-v1.0、anima-lllite-any-test-like-v2。
//   身體外框（BODY）：三個蛋形身體的位置，只壓前 40% 步數，頭和頭髮讓模型自己畫；沒有它身體會被畫長。
// 對外：LobbyDollLora.ready()（ComfyUI 開著、兩顆 LoRA 都在才 true）／draw(外觀英文)（回 dataURL：左正面、中間朝左側面、右背面，白底）
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const W = 1152, H = 448, SHEET = /(^|[\\/])mochidoll_sheet4-000006\.safetensors$/i, BASE = /(^|[\\/])mochidoll\.safetensors$/i, TURBO = /(^|[\\/])Turbo-ANIMA\.safetensors$/i;
    const BODY = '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';
    const IM = () => win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
    const urlOf = () => { const M = IM(), c = M && M.config && M.config.comfyuiDirect; return String((c && c.url) || '').trim().replace(/\/+$/, ''); };

    let _names = null;   // 這台 ComfyUI 裡那三顆的名字（資料夾用斜線還是反斜線看系統，照清單給的寫）
    async function find() {
        if (_names) return _names;
        const M = IM(), url = urlOf();
        if (!M || !url || !M.fetchComfyLists) return null;
        let list = [];
        try { list = ((await M.fetchComfyLists(url)) || {}).loras || []; } catch (e) { return null; }
        const all = (Array.isArray(list) ? list : []).map(x => String((x && (x.value || x.name)) || x));
        const pick = rx => all.find(n => rx.test(n));
        const r = { sheet: pick(SHEET), base: pick(BASE), turbo: pick(TURBO) };
        return (r.sheet && r.base && r.turbo) ? (_names = r) : null;
    }
    const ready = async () => !!(await find());

    // 沒有手腳的身體：外觀裡寫了鞋、手套、手上拿的，模型會硬長出腳和手，先拿掉
    const DROP = /\b(shoes?|sneakers?|boots?|sandals?|loafers?|slippers?|heels?|socks?|stockings|gloves?|gauntlets?|mittens?|bracers?|wristbands?|bracelets?|wristwatch|watch|rings?|holding|carrying|backpack|suitcase|handbag|messenger bag|tote bag)\b/i;
    function clean(look) {
        const parts = String(look || '').replace(/[|\n()（）]/g, ', ').split(',').map(s => s.trim()).filter(s => s && !DROP.test(s));
        const s = parts.join(', '), sex = /\b(1girl|woman|girl|female|lady)\b/i.test(s) ? '1girl' : /\b(1boy|man|boy|male|gentleman)\b/i.test(s) ? '1boy' : '';
        return (sex && !/\b1(girl|boy)\b/i.test(s) ? sex + ', ' : '') + (s || 'adult traveler');
    }
    // 戴帽子的：不多講這句，背面五次有四次光著頭（同種子比過，講了五次都有）
    const HAT = /\b(hat|cap|beret|hood|helmet|crown|beanie|bonnet|headscarf|turban|fedora)\b/i;
    const hat = s => HAT.test(s) ? ', the same hat worn in all three views, hat also visible from behind in the back view' : '';
    function workflow(n, look, seed) {
        look = clean(look);
        const text = 'mochidoll, chibi, solo character shown three times side by side, three figures only: front view on the left, side view facing left in the middle, '
            + 'back view on the right, white background, simple background, full body, ' + look + hat(look) + ', legless, rounded bottom';
        const lora = (name, w, m, c) => ({ class_type: 'LoraLoader', inputs: { lora_name: name, strength_model: w, strength_clip: 1, model: m, clip: c } });
        return {
            4: { class_type: 'UNETLoader', inputs: { unet_name: 'anima-base-v1.0.safetensors', weight_dtype: 'default' } },
            11: { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen_3_06b_base.safetensors', type: 'stable_diffusion' } },
            10: { class_type: 'VAELoader', inputs: { vae_name: 'qwen_image_vae.safetensors' } },
            20: lora(n.turbo, 0.8, ['4', 0], ['11', 0]), 21: lora(n.base, 1, ['20', 0], ['20', 1]), 22: lora(n.sheet, 0.75, ['21', 0], ['21', 1]),
            30: { class_type: 'ETN_LoadImageBase64', inputs: { image: BODY } },
            31: { class_type: 'ModelPatchLoader', inputs: { name: 'anima-lllite-any-test-like-v2.safetensors' } },
            32: { class_type: 'AnimaLLLiteApply', inputs: { model: ['22', 0], model_patch: ['31', 0], image: ['30', 0], strength: 0.6, start_percent: 0, end_percent: 0.4 } },
            5: { class_type: 'EmptyLatentImage', inputs: { width: W, height: H, batch_size: 1 } },
            6: { class_type: 'CLIPTextEncode', inputs: { text: text, clip: ['22', 1] } }, 7: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['22', 1] } },
            3: { class_type: 'KSampler', inputs: { seed: seed, steps: 12, cfg: 1, sampler_name: 'er_sde', scheduler: 'simple', denoise: 1, model: ['32', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
            8: { class_type: 'VAEDecode', inputs: { samples: ['3', 0], vae: ['10', 0] } },
            9: { class_type: 'SaveImage', inputs: { filename_prefix: 'aurelia/doll', images: ['8', 0] } },
        };
    }
    async function draw(look) {
        const MK = win.OS_MOCK || window.OS_MOCK;
        if (MK && MK.on && MK.on()) throw new Error('假回覆測試開著，小人不畫');
        const n = await find();
        if (!n) throw new Error(urlOf() ? 'ComfyUI 沒開，或裡面沒有小人 LoRA' : '還沒填 ComfyUI 的網址');
        return IM()._comfyRunWf(workflow(n, look, Math.floor(Math.random() * 2 ** 31)), urlOf());
    }
    win.LobbyDollLora = { ready, draw, clean };
    if (win !== window) window.LobbyDollLora = win.LobbyDollLora;
})();
