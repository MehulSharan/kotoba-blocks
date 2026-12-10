// sd-sentences.js — the Sweep D curated starter dataset, FINAL.
// Every sentence is a REAL Tatoeba sentence (id = the Tatoeba sentence id,
// t = the official English translation where one exists, tOrig = our own
// translation where Tatoeba has none). Hand-tokenized into word blocks
// with readings + Hepburn romaji + glosses. Bucket plan (block counts):
//   N5: 3×4  4×5  5×5  6×4  7×4  8×1   = 23
//   N4: 3×1  4×2  5×2  6×3  7×3  8×3   = 14
// sd-build.js re-verifies every id/text/translation against the live API
// before emitting the app banks (sd-qc.js then gates the emitted JSONs).

module.exports = {
  N5: [
    // ---- 3 blocks (4) — rounds 1-2 now have real variety -----------------
    { id: 13174522, text: '日本語を話せます。', t: 'I can speak Japanese.', audio: false, blocks: [
      { s: '日本語', r: 'にほんご', ro: 'nihongo', m: 'Japanese (language)' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '話せます', r: 'はなせます', ro: 'hanasemasu', m: 'can speak (potential, polite)' },
    ] },
    { id: 6828190, text: '学校へ行きます。', t: 'I go to school.', tOrig: true, audio: false, blocks: [
      { s: '学校', r: 'がっこう', ro: 'gakkou', m: 'school' },
      { s: 'へ', r: 'へ', ro: 'e', m: '(direction marker: to)' },
      { s: '行きます', r: 'いきます', ro: 'ikimasu', m: 'to go (polite)' },
    ] },
    { id: 13164768, text: '映画を見ています。', t: 'I am watching a film.', audio: false, blocks: [
      { s: '映画', r: 'えいが', ro: 'eiga', m: 'movie' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '見ています', r: 'みています', ro: 'mite imasu', m: 'is watching (progressive)' },
    ] },
    { id: 6828179, text: '新聞を読みます。', t: 'I read the newspaper.', tOrig: true, audio: false, blocks: [
      { s: '新聞', r: 'しんぶん', ro: 'shinbun', m: 'newspaper' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '読みます', r: 'よみます', ro: 'yomimasu', m: 'to read (polite)' },
    ] },
    // ---- 4 blocks (5) ------------------------------------------------------
    { id: 11600418, text: 'これはペンです。', t: 'This is a pen.', audio: false, blocks: [
      { s: 'これ', r: 'これ', ro: 'kore', m: 'this (thing near speaker)' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'ペン', r: 'ペン', ro: 'pen', m: 'pen' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
    { id: 157843, text: '私は学生です。', t: 'I am a student.', audio: true, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '学生', r: 'がくせい', ro: 'gakusei', m: 'student' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
    { id: 171592, text: '今日は暑いです。', t: 'It is hot today.', audio: false, blocks: [
      { s: '今日', r: 'きょう', ro: 'kyou', m: 'today' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '暑い', r: 'あつい', ro: 'atsui', m: 'hot (weather)' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
    { id: 188894, text: '駅はどこですか。', t: 'Where is the station?', audio: false, blocks: [
      { s: '駅', r: 'えき', ro: 'eki', m: 'station' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'どこ', r: 'どこ', ro: 'doko', m: 'where' },
      { s: 'ですか', r: 'ですか', ro: 'desu ka', m: 'is it? (polite question)' },
    ] },
    { id: 1171972, text: '電気を消してください。', t: 'Please turn off the light.', audio: true, blocks: [
      { s: '電気', r: 'でんき', ro: 'denki', m: 'electricity; light' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '消して', r: 'けして', ro: 'keshite', m: 'turn off (te-form request)' },
      { s: 'ください', r: 'ください', ro: 'kudasai', m: 'please (do)' },
    ] },
    // ---- 5 blocks (5) ------------------------------------------------------
    { id: 1000134, text: '私はコーヒーを飲みます。', t: 'I drink coffee.', audio: false, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'コーヒー', r: 'コーヒー', ro: 'koohii', m: 'coffee' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '飲みます', r: 'のみます', ro: 'nomimasu', m: 'to drink (polite)' },
    ] },
    { id: 80405, text: '明日は買い物に行きます。', t: 'Tomorrow I am going shopping.', audio: false, blocks: [
      { s: '明日', r: 'あした', ro: 'ashita', m: 'tomorrow' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '買い物', r: 'かいもの', ro: 'kaimono', m: 'shopping' },
      { s: 'に', r: 'に', ro: 'ni', m: '(purpose / target marker)' },
      { s: '行きます', r: 'いきます', ro: 'ikimasu', m: 'to go (polite)' },
    ] },
    { id: 219691, text: 'この本はとても面白い。', t: 'This book is really interesting.', audio: false, blocks: [
      { s: 'この', r: 'この', ro: 'kono', m: 'this (modifying a noun)' },
      { s: '本', r: 'ほん', ro: 'hon', m: 'book' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'とても', r: 'とても', ro: 'totemo', m: 'very' },
      { s: '面白い', r: 'おもしろい', ro: 'omoshiroi', m: 'interesting, fun' },
    ] },
    { id: 10961081, text: '鳥が水を飲んでいます。', t: 'The birds are drinking water.', audio: true, blocks: [
      { s: '鳥', r: 'とり', ro: 'tori', m: 'bird' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '水', r: 'みず', ro: 'mizu', m: 'water' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '飲んでいます', r: 'のんでいます', ro: 'nonde imasu', m: 'is drinking (progressive)' },
    ] },
    { id: 1180530, text: '私は音楽を聞いています。', t: 'I am listening to music.', tOrig: true, audio: false, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '音楽', r: 'おんがく', ro: 'ongaku', m: 'music' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '聞いています', r: 'きいています', ro: 'kiite imasu', m: 'is listening (progressive)' },
    ] },
    // ---- 6 blocks (4) ------------------------------------------------------
    { id: 7422036, text: '私はりんごが好きです。', t: 'I like apples.', audio: false, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'りんご', r: 'りんご', ro: 'ringo', m: 'apple' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '好き', r: 'すき', ro: 'suki', m: 'liked; fond of' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
    { id: 152733, text: '私は毎朝六時に起きます。', t: 'I get up at six every morning.', audio: false, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '毎朝', r: 'まいあさ', ro: 'maiasa', m: 'every morning' },
      { s: '六時', r: 'ろくじ', ro: 'rokuji', m: 'six o\'clock' },
      { s: 'に', r: 'に', ro: 'ni', m: '(time / indirect object marker)' },
      { s: '起きます', r: 'おきます', ro: 'okimasu', m: 'to get up (polite)' },
    ] },
    { id: 90977, text: '彼女は音楽が大好きです。', t: 'She likes music very much.', audio: false, blocks: [
      { s: '彼女', r: 'かのじょ', ro: 'kanojo', m: 'she; girlfriend' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '音楽', r: 'おんがく', ro: 'ongaku', m: 'music' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '大好き', r: 'だいすき', ro: 'daisuki', m: 'love; like very much' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
    { id: 9528731, text: 'トムは毎日、朝ご飯を食べます。', t: 'Tom eats breakfast every morning.', audio: false, blocks: [
      { s: 'トム', r: 'トム', ro: 'tomu', m: 'Tom' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '毎日', r: 'まいにち', ro: 'mainichi', m: 'every day' },
      { s: '朝ご飯', r: 'あさごはん', ro: 'asagohan', m: 'breakfast' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '食べます', r: 'たべます', ro: 'tabemasu', m: 'to eat (polite)' },
    ] },
    // ---- 7 blocks (3) ------------------------------------------------------
    { id: 10918580, text: '明日友達と映画を見に行きます。', t: 'I\'m going to see a movie tomorrow with friends.', audio: true, blocks: [
      { s: '明日', r: 'あした', ro: 'ashita', m: 'tomorrow' },
      { s: '友達', r: 'ともだち', ro: 'tomodachi', m: 'friend' },
      { s: 'と', r: 'と', ro: 'to', m: '(with; and)' },
      { s: '映画', r: 'えいが', ro: 'eiga', m: 'movie' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '見に', r: 'みに', ro: 'mi ni', m: '(in order) to see' },
      { s: '行きます', r: 'いきます', ro: 'ikimasu', m: 'to go (polite)' },
    ] },
    { id: 11021406, text: '毎週土曜日、サッカーの練習をします。', t: 'We practice soccer every Saturday.', audio: true, blocks: [
      { s: '毎週', r: 'まいしゅう', ro: 'maishuu', m: 'every week' },
      { s: '土曜日', r: 'どようび', ro: 'doyoubi', m: 'Saturday' },
      { s: 'サッカー', r: 'サッカー', ro: 'sakkaa', m: 'soccer' },
      { s: 'の', r: 'の', ro: 'no', m: '(possessive marker)' },
      { s: '練習', r: 'れんしゅう', ro: 'renshuu', m: 'practice' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: 'します', r: 'します', ro: 'shimasu', m: 'to do (polite)' },
    ] },
    { id: 1037850, text: '暇なときはよく音楽を聞いています。', t: 'I often spend my free time listening to music.', audio: false, blocks: [
      { s: '暇な', r: 'ひまな', ro: 'hima na', m: 'free (leisure time)' },
      { s: 'とき', r: 'とき', ro: 'toki', m: 'time, when' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'よく', r: 'よく', ro: 'yoku', m: 'often' },
      { s: '音楽', r: 'おんがく', ro: 'ongaku', m: 'music' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '聞いています', r: 'きいています', ro: 'kiite imasu', m: 'is listening (progressive)' },
    ] },
    // ---- 8 blocks (2) ------------------------------------------------------
    { id: 99789, text: '彼は毎日英語を勉強しますか。', t: 'Does he study English every day?', audio: false, blocks: [
      { s: '彼', r: 'かれ', ro: 'kare', m: 'he' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '毎日', r: 'まいにち', ro: 'mainichi', m: 'every day' },
      { s: '英語', r: 'えいご', ro: 'eigo', m: 'English (language)' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '勉強', r: 'べんきょう', ro: 'benkyou', m: 'study' },
      { s: 'しますか', r: 'しますか', ro: 'shimasu ka', m: 'do (you) do? (polite)' },
    ] },
    { id: 162678, text: '私の母は音楽が大好きです。', t: 'My mother loves music.', audio: false, blocks: [
      { s: '私', r: 'わたし', ro: 'watashi', m: 'I, me' },
      { s: 'の', r: 'の', ro: 'no', m: '(possessive marker)' },
      { s: '母', r: 'はは', ro: 'haha', m: 'mother' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '音楽', r: 'おんがく', ro: 'ongaku', m: 'music' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '大好き', r: 'だいすき', ro: 'daisuki', m: 'love; like very much' },
      { s: 'です', r: 'です', ro: 'desu', m: 'to be (polite)' },
    ] },
  ],

  N4: [
    // ---- 3 blocks (1) ------------------------------------------------------
    { id: 4709, text: 'すぐに戻ります。', t: 'I\'ll be back soon.', audio: false, blocks: [
      { s: 'すぐ', r: 'すぐ', ro: 'sugu', m: 'immediately; soon' },
      { s: 'に', r: 'に', ro: 'ni', m: '(indirect object / target marker)' },
      { s: '戻ります', r: 'もどります', ro: 'modorimasu', m: 'to return (polite)' },
    ] },
    // ---- 4 blocks (2) ------------------------------------------------------
    { id: 80435, text: '明日は降らないと思います。', t: 'I don\'t think it\'ll rain tomorrow.', audio: false, blocks: [
      { s: '明日', r: 'あした', ro: 'ashita', m: 'tomorrow' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '降らない', r: 'ふらない', ro: 'furanai', m: 'won\'t rain (plain)' },
      { s: 'と思います', r: 'とおもいます', ro: 'to omoimasu', m: 'I think (that...)' },
    ] },
    { id: 6001, text: '薬を飲まなければなりません。', t: 'I have to take medicine.', audio: false, blocks: [
      { s: '薬', r: 'くすり', ro: 'kusuri', m: 'medicine' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '飲まなければ', r: 'のまなければ', ro: 'nomanakereba', m: 'if (one) doesn\'t drink (ba-form)' },
      { s: 'なりません', r: 'なりません', ro: 'narimasen', m: 'it won\'t do (→ must)' },
    ] },
    // ---- 5 blocks (2) ------------------------------------------------------
    { id: 4260722, text: '窓を開けてもいいですか。', t: 'Can I open the window?', audio: true, blocks: [
      { s: '窓', r: 'まど', ro: 'mado', m: 'window' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '開けても', r: 'あけても', ro: 'aketemo', m: 'even if (I) open (te-form + mo)' },
      { s: 'いい', r: 'いい', ro: 'ii', m: 'good; okay' },
      { s: 'ですか', r: 'ですか', ro: 'desu ka', m: 'is it? (polite question)' },
    ] },
    { id: 921333, text: '外国に行ったことがあります。', t: 'I have been abroad.', audio: false, blocks: [
      { s: '外国', r: 'がいこく', ro: 'gaikoku', m: 'foreign country' },
      { s: 'に', r: 'に', ro: 'ni', m: '(indirect object / target marker)' },
      { s: '行った', r: 'いった', ro: 'itta', m: 'went (plain past)' },
      { s: 'ことが', r: 'ことが', ro: 'koto ga', m: '(experience marker)' },
      { s: 'あります', r: 'あります', ro: 'arimasu', m: 'to exist (polite)' },
    ] },
    // ---- 6 blocks (3) ------------------------------------------------------
    { id: 1616374, text: '大雪のため電車が遅れた。', t: 'The train was delayed on account of a heavy snow.', audio: false, blocks: [
      { s: '大雪', r: 'おおゆき', ro: 'ooyuki', m: 'heavy snow' },
      { s: 'の', r: 'の', ro: 'no', m: '(possessive marker)' },
      { s: 'ため', r: 'ため', ro: 'tame', m: 'because of' },
      { s: '電車', r: 'でんしゃ', ro: 'densha', m: 'train' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '遅れた', r: 'おくれた', ro: 'okureta', m: 'was delayed' },
    ] },
    { id: 6004, text: 'ここで写真を撮らないでください。', t: 'Please do not take photos here.', audio: false, blocks: [
      { s: 'ここ', r: 'ここ', ro: 'koko', m: 'here' },
      { s: 'で', r: 'で', ro: 'de', m: '(location-of-action marker)' },
      { s: '写真', r: 'しゃしん', ro: 'shashin', m: 'photo, picture' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '撮らないで', r: 'とらないで', ro: 'toranaide', m: 'not taking (naide-form)' },
      { s: 'ください', r: 'ください', ro: 'kudasai', m: 'please (do / don\'t)' },
    ] },
    { id: 10899657, text: 'きのう電車に傘を忘れました。', t: 'I left my umbrella on the train yesterday.', audio: true, blocks: [
      { s: 'きのう', r: 'きのう', ro: 'kinou', m: 'yesterday' },
      { s: '電車', r: 'でんしゃ', ro: 'densha', m: 'train' },
      { s: 'に', r: 'に', ro: 'ni', m: '(indirect object / target marker)' },
      { s: '傘', r: 'かさ', ro: 'kasa', m: 'umbrella' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '忘れました', r: 'わすれました', ro: 'wasuremashita', m: 'forgot (polite past)' },
    ] },
    // ---- 7 blocks (3) ------------------------------------------------------
    { id: 10918592, text: '熱があるので今日は休みます。', t: 'I have a fever, so I\'m taking today off.', audio: true, blocks: [
      { s: '熱', r: 'ねつ', ro: 'netsu', m: 'fever' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: 'ある', r: 'ある', ro: 'aru', m: 'to exist (plain)' },
      { s: 'ので', r: 'ので', ro: 'node', m: 'because, since' },
      { s: '今日', r: 'きょう', ro: 'kyou', m: 'today' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '休みます', r: 'やすみます', ro: 'yasumimasu', m: 'to rest; take time off (polite)' },
    ] },
    { id: 80357, text: '明日雨が降ったら、家にいます。', t: 'I will stay home if it rains tomorrow.', audio: false, blocks: [
      { s: '明日', r: 'あした', ro: 'ashita', m: 'tomorrow' },
      { s: '雨', r: 'あめ', ro: 'ame', m: 'rain' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '降ったら', r: 'ふったら', ro: 'futtara', m: 'if it rains (tara-form)' },
      { s: '家', r: 'いえ', ro: 'ie', m: 'home' },
      { s: 'に', r: 'に', ro: 'ni', m: '(indirect object / target marker)' },
      { s: 'います', r: 'います', ro: 'imasu', m: 'to exist (animate, polite)' },
    ] },
    { id: 115373, text: '彼は約束を守る人だ。', t: 'He keeps his word.', audio: false, blocks: [
      { s: '彼', r: 'かれ', ro: 'kare', m: 'he' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '約束', r: 'やくそく', ro: 'yakusoku', m: 'promise' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: '守る', r: 'まもる', ro: 'mamoru', m: 'to keep (a promise)' },
      { s: '人', r: 'ひと', ro: 'hito', m: 'person' },
      { s: 'だ', r: 'だ', ro: 'da', m: 'to be (plain)' },
    ] },
    // ---- 8 blocks (3) ------------------------------------------------------
    { id: 11013934, text: '頭が痛いので、今晩は早く寝ます。', t: 'I have a headache, so I\'m going to bed early tonight.', audio: true, blocks: [
      { s: '頭', r: 'あたま', ro: 'atama', m: 'head' },
      { s: 'が', r: 'が', ro: 'ga', m: '(subject marker)' },
      { s: '痛い', r: 'いたい', ro: 'itai', m: 'painful, hurts' },
      { s: 'ので', r: 'ので', ro: 'node', m: 'because, since' },
      { s: '今晩', r: 'こんばん', ro: 'konban', m: 'tonight' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: '早く', r: 'はやく', ro: 'hayaku', m: 'early; quickly' },
      { s: '寝ます', r: 'ねます', ro: 'nemasu', m: 'to sleep (polite)' },
    ] },
    { id: 7841579, text: '僕とお父さんはたまに一緒に釣りに行きます。', t: 'My father and I sometimes go fishing together.', audio: false, blocks: [
      { s: '僕', r: 'ぼく', ro: 'boku', m: 'I (casual, male)' },
      { s: 'と', r: 'と', ro: 'to', m: '(with; and)' },
      { s: 'お父さん', r: 'おとうさん', ro: 'otousan', m: '(my) father' },
      { s: 'は', r: 'は', ro: 'wa', m: '(topic marker)' },
      { s: 'たまに', r: 'たまに', ro: 'tamani', m: 'occasionally' },
      { s: '一緒に', r: 'いっしょに', ro: 'issho ni', m: 'together' },
      { s: '釣りに', r: 'つりに', ro: 'tsuri ni', m: '(in order) to fish' },
      { s: '行きます', r: 'いきます', ro: 'ikimasu', m: 'to go (polite)' },
    ] },
    { id: 11005001, text: 'うちに電話をかけましたが、誰もいませんでした。', t: 'I called home, but no one was there.', audio: true, blocks: [
      { s: 'うち', r: 'うち', ro: 'uchi', m: 'home' },
      { s: 'に', r: 'に', ro: 'ni', m: '(indirect object / target marker)' },
      { s: '電話', r: 'でんわ', ro: 'denwa', m: 'telephone; phone call' },
      { s: 'を', r: 'を', ro: 'o', m: '(direct object marker)' },
      { s: 'かけました', r: 'かけました', ro: 'kakemashita', m: 'made (a call) (polite past)' },
      { s: 'が', r: 'が', ro: 'ga', m: 'but' },
      { s: '誰も', r: 'だれも', ro: 'dare mo', m: 'no one (with negative)' },
      { s: 'いませんでした', r: 'いませんでした', ro: 'imasen deshita', m: 'wasn\'t there (polite past)' },
    ] },
  ],
};
