# Laplace comparison

Corpus fetched 2027-01-01: 32240 teams seen on Chaldea, 2000 replayable by our model. Run 2027-01-01.

Every team cleared its quest in Laplace at the 0.9 damage roll, NP only, one turn per wave.

| | all teams | NA servants and CEs only |
|---|---|---|
| run | 2000 | 1806 |
| built (servants, CEs, quest supported) | 1987 | 1793 |
| **replay clears in our engine** | 1799 / 1987 (90.5%) | 1616 / 1793 (90.1%) |
| **clears among the teams within the model** (clear, or short with nothing known missing) | 1799 / 1869 (96.3%) | 1616 / 1684 (96.0%) |
| **solver finds a clear on the same team** (0 s) | - | - |

## Outcomes

| outcome | teams |
|---|---|
| clears | 1799 |
| damage short | 143 |
| NP gauge short | 27 |
| not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) | 8 |
| engine: no servant in slot 1 | 5 |
| NP not modelled: Aozaki Aoko (func:transformServant) | 4 |
| engine: Elisabeth Báthory (Cinderella) skill 3 is on cooldown | 4 |
| not built: quest: unsupported quest: wave 3 清少納言 passive: buff wavestartFunction | 2 |
| engine: invalid order change slots | 1 |
| engine: no servant in slot 0 | 1 |
| engine: Chloe von Einzbern skill 1 is on cooldown | 1 |
| engine: Queen Medb cannot use skills (seal / stun) | 1 |
| engine: Koyanskaya of Dark skill 3 is on cooldown | 1 |
| not built: quest: unsupported quest: wave 3 マンドリカルド passive: buff wavestartFunction | 1 |
| not built: quest: unsupported quest: wave 3 アナスタシア＆ヴィイ passive: buff wavestartFunction | 1 |
| not built: quest: unsupported quest: wave 3 マーリン passive: buff wavestartFunction | 1 |

Damage short: median 8.9% of an enemy's HP left, max 100.0%.
Clears: smallest margin over the waves, median 2.7% overkill.
Short of damage or gauge with no dropped effect on the parts used (unexplained): 70 (teams 42349, 56300, 63462, 53764, 50068, 63087, 13455, 25590, 77801, 33617, 29287, 29833, 31068, 25111, 32584, 37271, 19646, 14774, 30837, 63542, 48656, 25501, 66681, 11300, 12751, 11686, 11688, 55517, 56392, 42337, 51604, 23592, 48069, 44499, 30410, 14811, 26119, 31195, 22262, 33571, 78870, 53838, 11823, 27597, 32169, 26350, 62791, 20453, 47774, 47967, 47972, 48746, 25109, 19609, 48027, 88856, 48055, 28640, 28641, 47241, 48140, 48105, 48192, 48204, 48205, 48157, 48160, 51133, 48182, 87481).

## Dropped effects on teams short of damage or gauge

Effects the compaction drops (not modelled), on the skills / NPs / passives / CEs the replay used; held: an effect kept with a condition on traits no member has (a trait granted in battle, not tracked).

| dropped | teams short | teams clearing |
|---|---|---|
| Aesc the Rain Witch s2: cond:atkUp cond:gainStar | 31 | 105 |
| Phantasmoon np: held:gainNp | 17 | 10 |
| Archetype: EARTH np: held:gainNp | 10 | 164 |
| 玉兎 passive: cond:cardUp | 7 | 0 |
| 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill | 7 | 0 |
| Baobhan Sith s3: func:gainHpFromTargets | 6 | 9 |
| Amor (Caren) passive: cond:atkUp | 5 | 2 |
| Ereshkigal np: cond:deathUp | 4 | 14 |
| Amor (Caren) s1: func:gainNpFromTargets | 4 | 0 |
| Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp | 4 | 1 |
| "First Hassan" s1: cond:cardUp | 4 | 0 |
| Demon King Nobunaga s1: cond:atkUp | 3 | 0 |
| Mash Kyrielight np: cond:atkUp cond:npDmgUp buff:skillRankUp | 3 | 0 |
| Xu Fu s3: held:npDmgUp held:gainNp | 2 | 111 |
| Xu Fu (Avenger) np: cond:atkUp | 2 | 3 |
| Ozymandias s2: rate:atkUp | 2 | 15 |
| Elisa the Nine-Tattooed Dragon s1: held:npDmgUp | 2 | 7 |
| Mysterious Alter Ego Λ s3: func:gainNpFromTargets | 2 | 0 |
| Kazuradrop s1: holderTrait:cardResDown | 1 | 15 |
| Bhīma s3: trigger:attackAfterFunction | 1 | 1 |
| Bhīma np: func:damageNp:extra | 1 | 1 |
| Chacha s3: cond:defDown | 1 | 1 |

## Teams

| team | quest | servants | replay | solver | dropped effects used |
|---|---|---|---|---|---|
| 53274 | 94138610/1 | Louhi, Altria Caster, Altria Caster | clears (min 100.9%) |  |  |
| 53291 | 94138610/1 | Louhi, Karna (Santa), Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 102.1%) |  |  |
| 24522 | 94091073/1 | Nemo, Habetrot, Nemo, Tenochtitlan | clears (min 109.4%) |  | Tenochtitlan s2: cond:defDown |
| 32623 | 94095711/1 | Aesc the Rain Witch, Oberon, Koyanskaya of Light | wave 3: wave not cleared, 3.0% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 20600 | 94061640/1 | Habetrot, Altria Caster, Xu Fu | clears (min 103.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 12096 | 93040103/1 | Ashiya Douman, Suzuka Gozen, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.0%) |  |  |
| 42349 | 94099812/1 | Ashiya Douman, Jeanne d'Arc (Alter), Oberon | wave 1: wave not cleared, 7.9% HP left |  |  |
| 68376 | 94090701/1 | Aesc the Rain Witch, Xu Fu (Avenger), Koyanskaya of Light, Oberon | wave 2: wave not cleared, 16.0% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Xu Fu (Avenger) np: cond:atkUp |
| 42436 | 94099812/1 | Habetrot, Euryale, Altria Caster, Xu Fu | clears (min 100.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 68365 | 94143917/1 | Louhi, Baobhan Sith, Scáthach-Skadi (Ruler), Oberon | wave 3: wave not cleared, 72.4% HP left |  | Baobhan Sith s3: func:gainHpFromTargets |
| 56665 | 94139115/1 | Kama, Kazuradrop, Scáthach-Skadi (Ruler) | clears (min 100.1%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 49892 | 94101310/1 | Koyanskaya of Dark, Ashiya Douman, Chloe von Einzbern, Oberon | clears (min 100.0%) |  |  |
| 25820 | 94061640/1 | Habetrot, Mary Anning, Altria Caster | clears (min 114.5%) |  |  |
| 51485 | 94136714/1 | UDK-Barghest, Altria Caster, Xu Fu | clears (min 103.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 11162 | 93040104/1 | Nitocris, Ashiya Douman, Ashiya Douman | clears (min 100.0%) |  |  |
| 11146 | 93040104/1 | Oberon, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 23664 | 93040103/1 | Ashiya Douman, Altria Pendragon, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.0%) |  |  |
| 24191 | 94091052/1 | Cú Chulainn (Prototype), Koyanskaya of Dark, Oberon | clears (min 102.0%) |  |  |
| 56664 | 94139115/1 | Phantasmoon, Nitocris (Alter), Oberon | wave 1: wave not cleared, 51.0% HP left |  | Phantasmoon np: held:gainNp |
| 24594 | 94091073/1 | Nemo, Habetrot, Altria Caster, Oberon | clears (min 101.0%) |  |  |
| 39213 | 94100105/1 | Ashiya Douman, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 32765 | 94095711/1 | Gilgamesh, Sizuki Soujyuro, Lady Avalon, Oberon | clears (min 101.0%) |  |  |
| 33109 | 94090702/1 | David, Oberon, Jinako Carigiri, Abigail Williams (Summer) | clears (min 100.5%) |  |  |
| 23689 | 94091022/1 | Oberon, Siegfried, Karna (Santa) | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 53642 | 94138610/1 | Louhi, Miyamoto Iori, Merlin, Oberon | clears (min 102.8%) |  |  |
| 68380 | 94095301/1 | Ashiya Douman, Cnoc na Riabh Yaraändoo, Carmilla, Oberon, Habetrot | clears (min 100.0%) |  |  |
| 26926 | 94083714/1 | Tamamo-no-Mae, Paracelsus von Hohenheim, Chen Gong, Xu Fu, Zhuge Liang (Lord El-Melloi II), Altria Caster | wave 3: f2 NP gauge below 100% |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 28101 | 94091042/1 | Habetrot, Altria Caster, Altria Caster | clears (min 110.2%) |  |  |
| 32886 | 94095711/1 | Kuonji Alice, Sizuki Soujyuro, Scáthach-Skadi (Ruler), Oberon | clears (min 105.4%) |  |  |
| 26653 | 94091611/1 | Siegfried, Koyanskaya of Light, Chloe von Einzbern, Koyanskaya of Light | clears (min 115.6%) |  |  |
| 40896 | 93040104/1 | Xu Fu (Avenger), Nitocris, Oberon | clears (min 100.0%) |  | Xu Fu (Avenger) np: cond:atkUp |
| 40418 | 94093410/1 | Tezcatlipoca, Bedivere, Zhuge Liang (Lord El-Melloi II), Oberon, Chloe von Einzbern | clears (min 100.5%) |  |  |
| 31405 | 94087110/1 | Koyanskaya of Light, Ishtar, Koyanskaya of Light, Zhuge Liang (Lord El-Melloi II) | clears (min 105.8%) |  | Ishtar s2: rate:mark |
| 21282 | 94090702/1 | Oda Nobunaga (Berserker), Jinako Carigiri, Oberon | clears (min 101.3%) |  |  |
| 49951 | 94101309/1 | Nitocris, Circe, Oberon | clears (min 100.0%) |  |  |
| 24615 | 94091073/1 | Hijikata Toshizo, Chen Gong, Altria Caster, Oberon | wave 2: invalid order change slots |  |  |
| 11135 | 94082615/1 | Sodom's Beast/Draco, Altria Caster, Morgan | clears (min 101.2%) |  |  |
| 24479 | 94091073/1 | Nemo (Santa), Sakata Kintoki, Oberon | clears (min 103.3%) |  | Nemo (Santa) s1: held:atkUp |
| 23868 | 94091032/1 | Penthesilea, Karna (Santa), Oberon | clears (min 102.3%) |  |  |
| 56300 | 94139009/1 | Louhi, Phantasmoon, Zhuge Liang (Lord El-Melloi II), Oberon | wave 1: wave not cleared, 4.7% HP left |  |  |
| 49880 | 94101310/1 | Xu Fu (Avenger), Kukulcan, Oberon | wave 3: wave not cleared, 2.0% HP left |  | Xu Fu (Avenger) np: cond:atkUp |
| 27211 | 94083721/1 | Tezcatlipoca, Archetype: EARTH, Martha (Santa) | clears (min 100.3%) |  |  |
| 56362 | 94139009/1 | Phantasmoon, Cnoc na Riabh Yaraändoo, Gilgamesh, Oberon | wave 2: wave not cleared, 8.7% HP left |  | Phantasmoon np: held:gainNp |
| 24537 | 94091072/1 | Karna (Santa), Oberon, Nemo (Santa) | clears (min 101.1%) |  | Nemo (Santa) s1: held:atkUp |
| 32673 | 94095711/1 | Cú Chulainn, Sizuki Soujyuro, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.1%) |  |  |
| 27621 | 94061640/1 | Taigong Wang, Gilgamesh, Helena Blavatsky | clears (min 101.8%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 25110 | 94066103/1 | Paracelsus von Hohenheim, Habetrot, Oberon | clears (min 114.0%) |  |  |
| 24549 | 94091073/1 | Nemo (Santa), Sakamoto Ryouma, Altria Caster, Oberon | clears (min 100.2%) |  |  |
| 24590 | 94091073/1 | Tenochtitlan, Habetrot, Nemo, Nemo | clears (min 103.0%) |  | Tenochtitlan s2: cond:defDown |
| 68367 | 94100110/1 | Elisa the Nine-Tattooed Dragon, Altria Caster, Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 100.6%) |  |  |
| 53482 | 94138610/1 | Altria Caster, Louhi, Altria Caster, Yui Shousetsu | clears (min 103.6%) |  |  |
| 30057 | 93040312/3 | Koyanskaya of Dark, Mélusine, Oberon | clears (min 107.2%) |  |  |
| 12947 | 94061640/1 | Habetrot, Hephaistíon, Habetrot | clears (min 100.9%) |  |  |
| 56477 | 94139105/1 | Phantasmoon, Abigail Williams (Summer), Oberon | wave 1: wave not cleared, 16.6% HP left |  | Phantasmoon np: held:gainNp |
| 80648 | 94139115/1 | Phantasmoon, Martha (Santa), Nitocris (Alter), Altria Pendragon (Santa Alter), Quetzalcoatl (Samba/Santa), Karna (Santa) | wave 1: wave not cleared, 51.9% HP left |  | Phantasmoon np: held:gainNp |
| 57564 | 94091611/1 | Miyamoto Iori, Altria Pendragon, Cnoc na Riabh Yaraändoo, Oberon, Hessian Lobo, Aŋra Mainiiu | clears (min 106.5%) |  |  |
| 63462 | 94143917/1 | Arash, Chloe von Einzbern, Chloe von Einzbern, Osakabehime, Oberon | wave 2: b0 NP gauge below 100% |  |  |
| 50764 | 93040101/1 | Thomas Edison, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 54176 | 94091073/1 | Elisabeth Báthory (Cinderella), Habetrot, Oberon, Martha (Santa), Mary Anning, Nemo (Santa) | clears (min 100.5%) |  |  |
| 55344 | 94091101/1 | Habetrot, Mary Anning, Altria Caster | clears (min 124.1%) |  |  |
| 53424 | 94138610/1 | Tezcatlipoca, Altria Caster, Altria Caster, Gilgamesh | clears (min 104.0%) |  |  |
| 53278 | 94138610/1 | Louhi, Lancelot, Altria Caster, Oberon | clears (min 105.0%) |  |  |
| 11670 | 94082615/1 | Sodom's Beast/Draco, Ortlinde, Altria Caster, Lady Avalon | clears (min 102.6%) |  |  |
| 26443 | 94091611/1 | Sodom's Beast/Draco, Ibuki-Douji (Berserker), Altria Caster, Altria Caster | clears (min 101.3%) |  |  |
| 38311 | 94098810/1 | Tezcatlipoca, Ryougi Shiki (Assassin), Altria Caster, Oberon, Chloe von Einzbern | clears (min 107.6%) |  |  |
| 69072 | 94100130/1 | Tezcatlipoca, Bedivere, Queen Medb, Oberon | clears (min 101.7%) |  |  |
| 27148 | 94090701/1 | Aesc the Rain Witch, Ozymandias, Oberon, Koyanskaya of Light | clears (min 101.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Ozymandias s2: rate:atkUp |
| 23113 | 94090701/1 | Sodom's Beast/Draco, Aesc the Rain Witch, Altria Caster, Oberon | wave 3: wave not cleared, 1.6% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 11788 | 93040105/1 | Ashiya Douman, Mecha Eli-chan Mk.II, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.0%) |  |  |
| 44810 | 93040312/3 | Mélusine, Oberon, Sizuki Soujyuro | clears (min 100.5%) |  |  |
| 53848 | 94138610/1 | Louhi, Altria Caster, Altria Caster | clears (min 100.7%) |  |  |
| 31694 | 94082615/1 | Sodom's Beast/Draco, Larva/Tiamat, Altria Caster, Lady Avalon | clears (min 100.1%) |  |  |
| 49949 | 94101310/1 | Aozaki Aoko, Ibuki-Douji (Berserker), Altria Caster, Oberon | wave 1: f0 has no NP we model |  |  |
| 39487 | 94100115/1 | Voyager, Miyamoto Iori, Scáthach-Skadi (Ruler), Oberon | clears (min 100.8%) |  | Voyager np: held:gainNp |
| 65873 | 94096911/1 | Altria Caster, Arash, Altria Caster, Hephaistíon | clears (min 100.1%) |  |  |
| 43044 | 94099812/1 | Yu Mei-ren (Lancer), Habetrot, Scáthach-Skadi (Ruler), Oberon | clears (min 103.7%) |  |  |
| 38441 | 94098810/1 | Kukulcan, Koyanskaya of Light, Cnoc na Riabh Yaraändoo, Oberon | clears (min 102.9%) |  |  |
| 62537 | 94100125/1 | Gilgamesh, Ryougi Shiki (Assassin), Altria Caster, Gray, Ishtar (Rider), Henry Jekyll & Hyde | clears (min 100.0%) |  |  |
| 28064 | 94090701/1 | Elisabeth Báthory (Cinderella), Aesc the Rain Witch, Habetrot, Leonardo da Vinci (Ruler), Oberon | clears (min 115.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21444 | 94080110/1 | Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Jinako Carigiri, Oberon | clears (min 107.1%) |  |  |
| 24575 | 94091073/1 | Ozymandias, Oberon, Suzuka Gozen (Vacay), Koyanskaya of Light | clears (min 100.5%) |  | Ozymandias s2: rate:atkUp |
| 33361 | 94095711/1 | Koyanskaya of Dark, Aesc the Rain Witch, Chloe von Einzbern | clears (min 102.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32709 | 94095711/1 | Murasaki Shikibu, Gilgamesh, Altria Caster | clears (min 100.3%) |  |  |
| 26838 | 93031307/3 | Xu Fu, Habetrot, Altria Caster | clears (min 140.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 23043 | 94090702/1 | Chen Gong, Hijikata Toshizo, Oberon, Jinako Carigiri | wave 1: no servant in slot 1 |  |  |
| 29970 | 93040312/3 | Hephaistíon, Tezcatlipoca, Altria Caster | clears (min 101.2%) |  |  |
| 56672 | 94139115/1 | Phantasmoon, Florence Nightingale (Santa), Oberon, Martha (Santa), Quetzalcoatl (Samba/Santa), Jason | wave 1: wave not cleared, 11.7% HP left |  | Phantasmoon np: held:gainNp |
| 38497 | 94098810/1 | Mysterious Heroine XX, Tezcatlipoca, Pope Johanna, Altria Caster | clears (min 103.1%) |  |  |
| 49855 | 94101310/1 | Larva/Tiamat, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 26249 | 93040104/1 | Archetype: EARTH, Nitocris, Koyanskaya of Light | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 24767 | 94066103/1 | Avicebron, Cú Chulainn, Oberon | clears (min 103.2%) |  |  |
| 36366 | 94088910/1 | Habetrot, Xu Fu, Altria Caster | clears (min 103.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 45700 | 94088910/1 | Habetrot, Sakata Kintoki (Rider), Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 101.1%) |  |  |
| 24184 | 94091052/1 | Karna (Santa), Archetype: EARTH, Oberon | clears (min 102.2%) |  | Archetype: EARTH np: held:gainNp |
| 53889 | 94091062/1 | Gilgamesh, Gilgamesh, Altria Caster | clears (min 100.4%) |  |  |
| 53303 | 94138609/1 | Tezcatlipoca, Karna (Santa), Altria Caster | clears (min 109.3%) |  |  |
| 38291 | 94098810/1 | Aozaki Aoko, Sizuki Soujyuro, Oberon, Oberon, Yui Shousetsu | wave 1: f0 has no NP we model |  |  |
| 39839 | 94100125/1 | Archetype: EARTH, Ashiya Douman, Oberon | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 21941 | 93020109/3 | Oberon, Archetype: EARTH, Elisabeth Báthory (Cinderella) | clears (min 100.1%) |  | Archetype: EARTH np: held:gainNp |
| 27528 | 93040101/1 | Nitocris, Koyanskaya of Light, Koyanskaya of Light | clears (min 100.0%) |  |  |
| 28630 | 94092809/1 | Sodom's Beast/Draco, Yui Shousetsu, Ibuki-Douji (Berserker), Altria Caster | clears (min 100.4%) |  |  |
| 50514 | 94092809/1 | Sakamoto Ryouma, Nemo (Santa), Altria Caster, Oberon | clears (min 109.5%) |  |  |
| 46657 | 94099812/1 | Iskandar, Hephaistíon, Zhuge Liang (Lord El-Melloi II) | clears (min 101.1%) |  |  |
| 38267 | 94098810/1 | Larva/Tiamat, Koyanskaya of Light, Koyanskaya of Dark, Oberon | clears (min 100.7%) |  |  |
| 49843 | 94101310/1 | Kukulcan, Ibuki-Douji (Berserker), Merlin, Koyanskaya of Light | clears (min 100.3%) |  |  |
| 68378 | 94089601/1 | Altria Pendragon (Lancer), Koyanskaya of Light, Oberon | clears (min 100.5%) |  |  |
| 30597 | 93040302/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 106.0%) |  |  |
| 32977 | 94066103/1 | Aesc the Rain Witch, Koyanskaya of Dark, Oberon | clears (min 116.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24787 | 94083714/1 | Chen Gong, Martha (Santa), Altria Caster, Xu Fu, Oberon | wave 2: f0 NP gauge below 100% |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 49022 | 94092809/1 | Habetrot, Altria Caster, Altria Caster, Oberon | clears (min 101.3%) |  |  |
| 29252 | 94093410/1 | Medusa, Oberon, Scáthach-Skadi (Ruler), Oberon | clears (min 106.1%) |  |  |
| 59494 | 94093410/1 | Roland, Ibuki-Douji (Berserker), Oberon | clears (min 102.4%) |  |  |
| 53715 | 94138609/1 | Nemo (Santa), Attila the San(ta), Altria Caster | clears (min 103.4%) |  | Nemo (Santa) s1: held:atkUp |
| 53325 | 94138609/1 | Karna (Santa), Mélusine, Altria Caster | clears (min 105.7%) |  |  |
| 13971 | 94073811/1 | Xu Fu, Katsushika Hokusai (Saber), Altria Caster, Altria Caster | clears (min 111.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 20263 | 94087110/1 | Ptolemaîos, Altria Caster, Oberon | clears (min 105.8%) |  |  |
| 45800 | 94096911/1 | Archetype: EARTH, Oberon, Sima Yi (Reines) | clears (min 100.1%) |  |  |
| 39233 | 94100105/1 | Nitocris, Ryougi Shiki (Assassin), Archetype: EARTH | clears (min 100.0%) |  |  |
| 27220 | 93031307/3 | Habetrot, Amakusa Shirou, Oberon | clears (min 110.2%) |  |  |
| 30462 | 93040103/1 | Ashiya Douman, Barghest, Koyanskaya of Dark, Oberon | clears (min 100.0%) |  |  |
| 37136 | 93040103/1 | Ibuki-Douji (Berserker), Altria Caster, Gilgamesh, Xu Fu | clears (min 107.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 69051 | 94095301/1 | Okada Izo, Larva/Tiamat, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 60686 | 94100501/1 | Siegfried, Koyanskaya of Light, Koyanskaya of Light, Oberon, Chloe von Einzbern | clears (min 104.9%) |  |  |
| 59420 | 94093201/1 | Mysterious Heroine X (Alter), Morgan, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 102.0%) |  |  |
| 30706 | 93040312/3 | Aesc the Rain Witch, Altria Caster, Altria Caster | clears (min 100.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 25187 | 94066107/1 | Archetype: EARTH, Ishtar, Oberon | clears (min 100.7%) |  | Ishtar s2: rate:mark |
| 23640 | 94091012/1 | Altria Caster, Ishtar, Oberon | clears (min 102.0%) |  | Ishtar s2: rate:mark |
| 29436 | 94093410/1 | Medusa, Oberon, Scáthach-Skadi (Ruler), Zhuge Liang (Lord El-Melloi II) | clears (min 102.0%) |  |  |
| 53764 | 94138610/1 | Louhi, Katsushika Hokusai (Saber), Altria Caster, Abigail Williams (Santa) | wave 3: wave not cleared, 1.6% HP left |  |  |
| 56715 | 94139115/1 | Phantasmoon, Nitocris (Alter), Abigail Williams (Summer) | wave 1: wave not cleared, 52.1% HP left |  | Phantasmoon np: held:gainNp |
| 56721 | 94139115/1 | Phantasmoon, Martha (Santa), Oberon | wave 1: wave not cleared, 14.6% HP left |  | Phantasmoon np: held:gainNp |
| 24432 | 94082615/1 | Carmilla, Koyanskaya of Light, Koyanskaya of Dark, Oberon | clears (min 106.9%) |  |  |
| 22084 | 94087109/1 | Jason, Altria Caster, Altria Caster | clears (min 117.0%) |  |  |
| 22237 | 94090325/1 | Sakamoto Ryouma, Iyo, Oberon, Prince of Lan Ling, Chacha, Saika Magoichi | clears (min 100.7%) |  |  |
| 36456 | 94095711/1 | Ibuki-Douji (Berserker), Lady Avalon, Tamamo-no-Mae | clears (min 100.7%) |  |  |
| 52805 | 94091611/1 | Ryougi Shiki (Saber), Altria Caster, Altria Caster | clears (min 100.5%) |  |  |
| 50068 | 94101310/1 | Altria Caster, Ortlinde, Abigail Williams, Oberon | wave 3: wave not cleared, 9.8% HP left |  |  |
| 63539 | 94143917/1 | Ibuki-Douji (Berserker), Phantasmoon, Gilgamesh, Oberon | clears (min 101.0%) |  | Phantasmoon np: held:gainNp |
| 14053 | 93040103/1 | Minamoto-no-Raikou, Ashiya Douman, Sima Yi (Reines), Oberon | clears (min 100.0%) |  |  |
| 42712 | 94090702/1 | Altria Caster, Altria Caster, Lady Avalon | clears (min 104.4%) |  |  |
| 21065 | 94090702/1 | David, Oberon, Cnoc na Riabh Yaraändoo, Elisa the Nine-Tattooed Dragon | clears (min 101.4%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 33409 | 94061640/1 | Archetype: EARTH, Zhang Jue, Sakata Kintoki (Rider) | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 13323 | 94061640/1 | Archetype: EARTH, Taigong Wang, Sakata Kintoki (Rider) | clears (min 106.1%) |  | Archetype: EARTH np: held:gainNp |
| 78278 | 94066107/1 | Ishtar, Archetype: EARTH, Oberon | clears (min 102.6%) |  | Ishtar s2: rate:mark |
| 11645 | 94076311/1 | Elisa the Nine-Tattooed Dragon, Billy the Kid, Scáthach-Skadi (Ruler), Oberon | clears (min 104.5%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 29726 | 94083720/1 | Gilgamesh, Chloe von Einzbern, Altria Caster | clears (min 102.7%) |  |  |
| 50855 | 94091012/1 | Altria Caster, Gilgamesh, Oberon | clears (min 100.5%) |  |  |
| 23952 | 94091042/1 | Ibuki-Douji (Berserker), Sodom's Beast/Draco, Altria Caster | clears (min 110.0%) |  |  |
| 23792 | 94091032/1 | Bedivere, Karna (Santa), Oberon | clears (min 101.8%) |  |  |
| 55420 | 94091072/1 | Euryale, Karna (Santa), Oberon | clears (min 103.3%) |  |  |
| 28453 | 94092809/1 | Queen Medb, Taigong Wang, Scáthach-Skadi (Ruler), Oberon | clears (min 100.2%) |  |  |
| 32662 | 94093410/1 | Miyamoto Iori, Charlemagne, Queen Medb, Oberon | clears (min 100.3%) |  |  |
| 56730 | 94139115/1 | Nitocris (Alter), Phantasmoon, Florence Nightingale (Santa), Oberon | wave 1: wave not cleared, 54.7% HP left |  | Phantasmoon np: held:gainNp |
| 38233 | 94098809/1 | Taigong Wang, Suzuka Gozen (Vacay), Ozymandias | clears (min 108.3%) |  | Ozymandias s2: rate:atkUp |
| 35746 | 94088705/1 | Altria Pendragon (Archer), Martha (Santa), Altria Caster, Xu Fu | clears (min 101.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 45730 | 93040104/1 | Xu Fu (Avenger), Nitocris, Ashiya Douman | clears (min 100.0%) |  | Xu Fu (Avenger) np: cond:atkUp |
| 49705 | 93040104/1 | Ereshkigal, Xu Fu (Avenger), Ashiya Douman | wave 1: wave not cleared, 0.0% HP left |  | Ereshkigal np: cond:deathUp |
| 21057 | 94090702/1 | David, Oberon, Cnoc na Riabh Yaraändoo, Aŋra Mainiiu, Antonio Salieri, Mysterious Ranmaru X | clears (min 102.4%) |  |  |
| 69053 | 94095301/1 | Louhi, Lilith, Scáthach-Skadi (Ruler), Oberon | clears (min 101.5%) |  |  |
| 31061 | 94095302/1 | Jeanne d'Arc (Alter), Cnoc na Riabh Yaraändoo, Oberon | clears (min 106.1%) |  |  |
| 30054 | 93040312/3 | Gilgamesh, Sodom's Beast/Draco, Altria Caster | clears (min 105.1%) |  |  |
| 33478 | 94083706/1 | Ashiya Douman, Baobhan Sith, Oberon | wave 2: wave not cleared, 3.4% HP left |  | Baobhan Sith s3: func:gainHpFromTargets |
| 23831 | 94091022/1 | Altria Pendragon, Karna (Santa), Oberon | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 24157 | 94091052/1 | Aesc the Rain Witch, Uesugi Kenshin, Oberon | clears (min 101.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24022 | 94091042/1 | Nemo (Santa), Altria Caster, Sakamoto Ryouma | clears (min 103.9%) |  |  |
| 36756 | 94091072/1 | Queen Medb, Oberon, Ozymandias | clears (min 100.3%) |  | Ozymandias s2: rate:atkUp |
| 56688 | 94139115/1 | Phantasmoon, Nitocris (Alter), Phantasmoon | wave 1: wave not cleared, 67.4% HP left |  | Phantasmoon np: held:gainNp |
| 53349 | 94138609/1 | Bedivere, Oberon, Koyanskaya of Dark | clears (min 111.2%) |  |  |
| 82778 | 94138609/1 | Koyanskaya of Dark, Louhi, Attila the San(ta) | clears (min 103.0%) |  |  |
| 22426 | 94090209/1 | Koyanskaya of Light, Kukulcan, Koyanskaya of Light, Oberon | clears (min 101.4%) |  |  |
| 33570 | 94095711/1 | Minamoto-no-Raikou/Ushi Gozen, Scáthach-Skadi, Scáthach-Skadi (Ruler) | clears (min 102.4%) |  |  |
| 30471 | 94091611/1 | Altria Pendragon (Alter), Koyanskaya of Light, Oberon | clears (min 102.0%) |  |  |
| 50440 | 94096911/1 | Ptolemaîos, Altria Caster, Pope Johanna, Altria Caster | clears (min 100.1%) |  |  |
| 43543 | 94100130/1 | Archetype: EARTH, Oberon, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 22736 | 93020402/3 | Oberon, Cú Chulainn, Elisabeth Báthory (Cinderella) | wave 3: f2 skill 3 is on cooldown |  |  |
| 12030 | 93040104/1 | Archetype: EARTH, Utsumi Erice (Avenger), Ashiya Douman | clears (min 100.0%) |  |  |
| 41861 | 93040104/1 | Oberon, Ashiya Douman, Ereshkigal | clears (min 100.0%) |  | Ereshkigal np: cond:deathUp |
| 65759 | 94090702/1 | Kazuradrop, Lilith, Scáthach-Skadi (Ruler) | wave 1: f0 NP gauge below 100% |  | Kazuradrop s1: holderTrait:cardResDown |
| 69058 | 94093201/1 | Vlad III, Altria Caster, Arash, Tamamo-no-Mae, Oberon | clears (min 100.2%) |  |  |
| 38931 | 94100502/1 | Altria Caster, Altria Caster, Gilgamesh | clears (min 100.1%) |  |  |
| 25231 | 94089601/1 | Morgan, Sima Yi (Reines), Oberon | clears (min 103.7%) |  |  |
| 24080 | 94061635/1 | Spartacus, Archetype: EARTH, Lu Bu Fengxian, Oberon | clears (min 102.9%) |  | Archetype: EARTH np: held:gainNp |
| 49420 | 94066106/1 | Cú Chulainn, Koyanskaya of Light, Jinako Carigiri | clears (min 101.0%) |  |  |
| 13279 | 94078610/1 | Vritra, Altria Caster, Karna (Santa), Oberon | clears (min 103.5%) |  |  |
| 11684 | 94083713/1 | Oberon, Mélusine, Ashiya Douman | clears (min 100.0%) |  |  |
| 23546 | 94091012/1 | Ashiya Douman, Baobhan Sith, Oberon | wave 2: wave not cleared, 1.5% HP left |  | Baobhan Sith s3: func:gainHpFromTargets |
| 31018 | 94082614/1 | Altria Caster, Xu Fu, Ibuki-Douji (Berserker) | clears (min 102.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 26582 | 94091611/1 | Yui Shousetsu, Senji Muramasa, Altria Caster | clears (min 109.0%) |  |  |
| 38455 | 94098810/1 | Kukulcan, Koyanskaya of Light, Cnoc na Riabh Yaraändoo, Oberon | clears (min 102.1%) |  |  |
| 63332 | 94143913/1 | Louhi, Phantasmoon, Oberon | clears (min 111.6%) |  | Phantasmoon np: held:gainNp |
| 56960 | 94100115/1 | Miyamoto Iori, Elisa the Nine-Tattooed Dragon, Cnoc na Riabh Yaraändoo, Oberon | wave 1: wave not cleared, 0.2% HP left |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 27200 | 93000612/3 | Paracelsus von Hohenheim, Baobhan Sith, Oberon | clears (min 107.4%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 20858 | 93020109/3 | Habetrot, Sakata Kintoki (Rider), Oberon, Cnoc na Riabh Yaraändoo | clears (min 122.1%) |  |  |
| 21260 | 93031301/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 143.1%) |  |  |
| 28686 | 93040101/1 | Ashiya Douman, Nitocris, Hans Christian Andersen | clears (min 100.0%) |  | Hans Christian Andersen np: rate:atkUp |
| 25648 | 94090702/1 | Oda Nobunaga (Berserker), Abigail Williams (Summer), Oberon, Cnoc na Riabh Yaraändoo | clears (min 101.6%) |  |  |
| 63087 | 94137201/1 | Mélusine, Altria Pendragon (Lancer), Oberon | wave 2: wave not cleared, 7.1% HP left |  |  |
| 45262 | 94066103/1 | Koyanskaya of Dark, Archetype: EARTH, Oberon | clears (min 100.2%) |  | Archetype: EARTH np: held:gainNp |
| 49520 | 94061635/1 | Archetype: EARTH, Oberon, Sizuki Soujyuro | clears (min 102.9%) |  |  |
| 12313 | 94067634/1 | Altria Caster, Habetrot, Altria Caster | clears (min 104.2%) |  |  |
| 13455 | 94083714/1 | Tezcatlipoca, Sodom's Beast/Draco, Altria Caster, Oberon | wave 1: wave not cleared, 2.9% HP left |  |  |
| 11679 | 94083714/1 | Martha (Santa), Altria Caster, Chen Gong, Altria Caster, Oberon | clears (min 106.4%) |  |  |
| 45760 | 94088911/1 | Sima Yi (Reines), Lady Avalon, Altria Caster, Altria Caster | clears (min 103.3%) |  |  |
| 24147 | 94091052/1 | Karna (Santa), Nemo (Santa), Oberon | clears (min 101.1%) |  | Nemo (Santa) s1: held:atkUp |
| 24053 | 94091042/1 | Taigong Wang, Sakata Kintoki (Rider), Taigong Wang | clears (min 100.8%) |  |  |
| 54688 | 94091032/1 | Altria Caster, Altria Pendragon, Altria Caster | clears (min 107.1%) |  |  |
| 51777 | 94092809/1 | Queen Medb, Nemo (Santa), Lady Avalon, Oberon | clears (min 100.1%) |  | Nemo (Santa) s1: held:atkUp |
| 56481 | 94139105/1 | Phantasmoon, Abigail Williams (Summer), Oberon | wave 1: wave not cleared, 16.6% HP left |  | Phantasmoon np: held:gainNp |
| 29724 | 94082615/1 | Sodom's Beast/Draco, Ortlinde, Altria Caster, Gilgamesh | clears (min 100.9%) |  |  |
| 52979 | 94091611/1 | Miyamoto Iori, Altria Pendragon, Koyanskaya of Dark, Oberon | clears (min 100.5%) |  |  |
| 32458 | 94095812/1 | Habetrot, Mary Anning, Altria Caster | clears (min 110.9%) |  |  |
| 38220 | 94098810/1 | Tezcatlipoca, Sitonai, Altria Caster, Oberon | clears (min 103.9%) |  | Sitonai s3: rate:atkUp rate:regainStar; Sitonai s3: held:atkUp |
| 51599 | 94136714/1 | Xu Fu, Ptolemaîos, Koyanskaya of Light | clears (min 107.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 63648 | 94143917/1 | Altria Caster, Miyamoto Musashi (Berserker), Chloe von Einzbern | clears (min 104.1%) |  | Miyamoto Musashi (Berserker) s2: buff:multiattack cond:powerUp |
| 90465 | 94143911/1 | Cú Chulainn, Koyanskaya of Light | clears (min 115.7%) |  |  |
| 34113 | 93040101/1 | Ashiya Douman, Ashiya Douman, Ryougi Shiki (Saber) | clears (min 100.0%) |  |  |
| 25590 | 93031305/3 | Cú Chulainn, William Shakespeare, Koyanskaya of Light | wave 3: wave not cleared, 0.2% HP left |  |  |
| 27455 | 94093202/1 | Sakata Kintoki, Cnoc na Riabh Yaraändoo, Koyanskaya of Light, Oberon | clears (min 101.9%) |  |  |
| 77801 | 94093202/1 | Lilith, Jeunesse Crane, Scáthach-Skadi (Ruler), Oberon | wave 1: wave not cleared, 29.5% HP left |  |  |
| 50851 | 94090701/1 | Elisabeth Báthory (Cinderella), Archetype: EARTH, Habetrot, Koyanskaya of Light, Oberon | wave 3: f0 skill 3 is on cooldown |  | Archetype: EARTH np: held:gainNp |
| 63748 | 94095301/1 | Morgan, Aesc the Rain Witch, Nitocris, Oberon | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 56795 | 94089602/1 | Ashiya Douman, Phantasmoon, Oberon | clears (min 100.0%) |  | Phantasmoon np: held:gainNp |
| 48747 | 94089601/1 | Aesc the Rain Witch, Altria Caster, Suzuka Gozen (Vacay), Oberon | clears (min 100.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 20753 | 93040203/3 | Paracelsus von Hohenheim, Thrúd, Altria Caster | clears (min 102.8%) |  |  |
| 22737 | 94061640/1 | Oberon, Habetrot, Elisabeth Báthory (Cinderella) | wave 3: f2 skill 3 is on cooldown |  |  |
| 42720 | 94061635/1 | Ereshkigal, Altria Caster, Altria Caster | clears (min 106.5%) |  | Ereshkigal np: cond:deathUp |
| 48315 | 94066102/1 | Archetype: EARTH, Altria Pendragon, Oberon | clears (min 100.7%) |  | Archetype: EARTH np: held:gainNp |
| 39649 | 94066105/1 | Jinako Carigiri, Mordred (Rider), Altria Caster | clears (min 110.2%) |  |  |
| 20998 | 94077814/1 | Euryale, Oberon, Arash, Altria Caster, Oberon | clears (min 100.5%) |  |  |
| 12489 | 94083721/1 | Archetype: EARTH, Zhuge Liang (Lord El-Melloi II), Koyanskaya of Light, Oberon | clears (min 101.4%) |  |  |
| 23480 | 94083713/1 | Oberon, Penthesilea, Altria Pendragon (Alter) | clears (min 100.5%) |  |  |
| 33617 | 94083713/1 | Oberon, Mélusine | wave 3: f1 NP gauge below 100% |  |  |
| 33975 | 94083713/1 | Oberon, Ereshkigal, Tamamo-no-Mae (Lancer) | clears (min 102.2%) |  |  |
| 25484 | 94083706/1 | David, Arash, Morgan, Oberon | clears (min 100.3%) |  |  |
| 23947 | 94091042/1 | Taigong Wang, Bartholomew Roberts, Oberon | clears (min 102.7%) |  |  |
| 54740 | 94091042/1 | Habetrot, Altria Caster, Sodom's Beast/Draco | clears (min 118.9%) |  |  |
| 55038 | 94091042/1 | Suzuka Gozen (Vacay), Altria Caster, Oberon | clears (min 101.7%) |  |  |
| 31300 | 94092809/1 | Suzuka Gozen (Vacay), Altria Caster, Sodom's Beast/Draco, Oberon | clears (min 101.1%) |  |  |
| 54227 | 94091062/1 | Aesc the Rain Witch, Altria Caster, Oberon | clears (min 109.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 29238 | 94093410/1 | Kriemhild, Tezcatlipoca, Altria Caster, Gilgamesh | clears (min 102.9%) |  |  |
| 61153 | 94093410/1 | Altria Pendragon, Miyamoto Iori, Cnoc na Riabh Yaraändoo, Oberon, Hessian Lobo, Aŋra Mainiiu | clears (min 119.0%) |  |  |
| 30091 | 94093410/1 | Koyanskaya of Dark, Cnoc na Riabh Yaraändoo, Sakata Kintoki, Oberon, Antonio Salieri | clears (min 103.7%) |  |  |
| 29287 | 94093409/1 | Mélusine, Morgan, Oberon | wave 2: wave not cleared, 29.8% HP left |  |  |
| 27657 | 94069712/1 | Circe, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 29833 | 94082615/1 | Locusta, Tezcatlipoca, Altria Caster | wave 3: wave not cleared, 21.5% HP left |  |  |
| 25593 | 94082615/1 | Sakata Kintoki, Merlin, Tezcatlipoca, Oberon | clears (min 100.2%) |  |  |
| 20399 | 94087110/1 | Amor (Caren), Scáthach-Skadi (Ruler), Bartholomew Roberts, Oberon, Aŋra Mainiiu | wave 2: f0 NP gauge below 100% |  | Amor (Caren) passive: cond:atkUp; Amor (Caren) s1: func:gainNpFromTargets |
| 20261 | 94087110/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 100.3%) |  |  |
| 25863 | 94090209/1 | Koyanskaya of Dark, Oberon, Archetype: EARTH | clears (min 102.9%) |  | Archetype: EARTH np: held:gainNp |
| 26465 | 94091611/1 | Yamato Takeru, Sodom's Beast/Draco, Altria Caster, Oberon | clears (min 101.4%) |  |  |
| 26480 | 94091610/1 | Ibuki-Douji (Berserker), Lady Avalon, Altria Caster | clears (min 112.2%) |  |  |
| 67828 | 94097714/1 | Altria Pendragon, Oberon, Habetrot, Chen Gong | clears (min 102.8%) |  |  |
| 38530 | 94098810/1 | Hibiki & Chikagi, Nemo, Altria Caster, Oberon | clears (min 102.8%) |  |  |
| 43508 | 94088715/1 | Altria Caster, Suzuka Gozen (Vacay), Altria Caster, Oberon | clears (min 102.4%) |  |  |
| 44082 | 94088715/1 | Ibuki-Douji (Berserker), Nemo, Cnoc na Riabh Yaraändoo, Oberon | clears (min 101.7%) |  |  |
| 48919 | 94100110/1 | Chloe von Einzbern, Arash, Altria Caster, Oberon, Asclepius, Chloe von Einzbern | clears (min 100.0%) |  |  |
| 53984 | 94100110/1 | Chloe von Einzbern, Arash, Altria Caster, Oberon, Gilgamesh | clears (min 100.8%) |  |  |
| 33632 | 93020109/3 | Ozymandias, Aesc the Rain Witch, Koyanskaya of Light | wave 3: wave not cleared, 2.9% HP left |  | Ozymandias s2: rate:atkUp; Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24931 | 93020204/3 | Oberon, Elisabeth Báthory (Cinderella), Cú Chulainn | wave 3: f1 skill 3 is on cooldown |  |  |
| 37143 | 93030503/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 101.8%) |  |  |
| 76348 | 93040101/1 | Nitocris, Thomas Edison, Koyanskaya of Light | clears (min 100.0%) |  |  |
| 63899 | 94095301/1 | Morgan, Aesc the Rain Witch, Ashiya Douman, Oberon | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 68659 | 94100501/1 | Altria Pendragon (Alter), Koyanskaya of Light, Koyanskaya of Light, Oberon, Chloe von Einzbern | clears (min 101.4%) |  |  |
| 14851 | 93040105/1 | Ashiya Douman, Sodom's Beast/Draco, Oberon | clears (min 100.0%) |  |  |
| 11789 | 93040105/1 | Ashiya Douman, Jeanne d'Arc Alter (Berserker), Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.0%) |  |  |
| 31068 | 94095302/1 | Bedivere, Wu Zetian (Caster), Jinako Carigiri, Oberon | wave 1: wave not cleared, 2.5% HP left |  |  |
| 42865 | 94086601/1 | Tezcatlipoca, Bedivere, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 101.1%) |  |  |
| 25656 | 93040102/1 | Sakata Kintoki, Queen Medb, Bartholomew Roberts, Oberon | clears (min 101.6%) |  |  |
| 31207 | 93040102/1 | Beowulf, Koyanskaya of Light, Minamoto-no-Raikou (Lancer), Oberon | clears (min 101.9%) |  |  |
| 25686 | 94086602/1 | Okada Izo, Altria Caster, Altria Caster | clears (min 103.4%) |  |  |
| 23283 | 94089601/1 | Tamamo-no-Mae, Gilgamesh, Chen Gong, Oberon, Zhuge Liang (Lord El-Melloi II) | clears (min 128.7%) |  |  |
| 37623 | 94089601/1 | Aesc the Rain Witch, Chloe von Einzbern, Koyanskaya of Light, Koyanskaya of Dark, Paul Bunyan, Jaguar Warrior | clears (min 101.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21086 | 94061640/1 | Aesc the Rain Witch, Koyanskaya of Dark, Altria Pendragon Alter (Rider) | wave 1: wave not cleared, 3.2% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 57312 | 94066103/1 | Hibiki & Chikagi, Amor (Caren), Tezcatlipoca | wave 3: wave not cleared, 5.2% HP left |  | Amor (Caren) passive: cond:atkUp |
| 25111 | 94066102/1 | Jason, Paracelsus von Hohenheim, Nero Claudius (Bride), Altria Caster | wave 3: f0 NP gauge below 100% |  |  |
| 25100 | 94066107/1 | Archetype: EARTH, Elisa the Nine-Tattooed Dragon, Oberon | clears (min 105.5%) |  | Archetype: EARTH np: held:gainNp |
| 48874 | 94066104/1 | Gray, Tezcatlipoca, Tezcatlipoca, Jinako Carigiri, Pārvatī, Amor (Caren) | clears (min 105.9%) |  | Amor (Caren) passive: cond:atkUp |
| 11133 | 94083721/1 | Merlin, Sakata Kintoki, Archetype: EARTH, Oberon | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 23340 | 94083707/1 | Ashiya Douman, Archetype: EARTH, Merlin, Oberon | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 11179 | 94081910/1 | Altria Caster, Altria Pendragon (Archer), Altria Caster, Helena Blavatsky | clears (min 101.6%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 53873 | 94091022/1 | Morgan, Karna (Santa), Oberon | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 46179 | 94088910/1 | Xu Fu, Habetrot, Altria Caster | clears (min 103.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 30016 | 94091012/1 | Mysterious Heroine X (Alter), Koyanskaya of Dark, Oberon | clears (min 100.7%) |  |  |
| 54972 | 94091052/1 | Karna (Santa), Oberon, Nemo (Santa) | clears (min 101.5%) |  | Nemo (Santa) s1: held:atkUp |
| 39477 | 94091042/1 | Altria Caster, Aesc the Rain Witch, Altria Caster | clears (min 100.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24639 | 94091072/1 | Euryale, Karna (Santa), Oberon | clears (min 103.3%) |  |  |
| 37442 | 94091072/1 | Sodom's Beast/Draco, Elisa the Nine-Tattooed Dragon, Altria Caster | clears (min 101.9%) |  |  |
| 31301 | 94092809/1 | Suzuka Gozen (Vacay), Altria Caster, Altria Caster, Oberon | clears (min 103.6%) |  |  |
| 56436 | 94139009/1 | Phantasmoon, Koyanskaya of Dark, Oberon | wave 2: wave not cleared, 32.2% HP left |  | Phantasmoon np: held:gainNp |
| 53500 | 94138609/1 | Karna (Santa), Tezcatlipoca, Oberon | clears (min 101.3%) |  |  |
| 27913 | 94082615/1 | Sodom's Beast/Draco, Jinako Carigiri, Tezcatlipoca, Altria Caster | clears (min 100.2%) |  |  |
| 32584 | 94095710/1 | Oberon, Mélusine, Xu Fu | wave 1: wave not cleared, 12.8% HP left |  |  |
| 32835 | 94095803/1 | Altria Caster, Durgā | clears (min 112.6%) |  |  |
| 66539 | 94096911/1 | Tezcatlipoca, Oda Nobunaga (Berserker), Altria Caster, Oberon | clears (min 100.8%) |  |  |
| 37271 | 94097715/1 | Locusta, Tezcatlipoca, Altria Caster | wave 3: wave not cleared, 22.2% HP left |  |  |
| 37280 | 94097715/1 | Carmilla, Koyanskaya of Light, Sima Yi (Reines), Oberon | clears (min 100.1%) |  |  |
| 42453 | 94099812/1 | Aesc the Rain Witch, Altria Caster, Altria Caster | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 50178 | 94101310/1 | Ereshkigal, Altria Caster, Lady Avalon | clears (min 100.7%) |  | Ereshkigal np: cond:deathUp |
| 49861 | 94101310/1 | Larva/Tiamat, Ashiya Douman, Chloe von Einzbern, Oberon | clears (min 100.0%) |  |  |
| 63563 | 94143911/1 | Mysterious Ranmaru X, Altria Caster, Sakamoto Ryouma | clears (min 114.2%) |  |  |
| 67477 | 94100110/1 | Ptolemaîos, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 39979 | 94100130/1 | Ortlinde, Bedivere, Altria Caster, Oberon | clears (min 104.5%) |  |  |
| 24750 | 93000612/3 | Zhang Jue, Tristan, Archetype: EARTH | clears (min 100.5%) |  | Archetype: EARTH np: held:gainNp |
| 36792 | 93020109/3 | Habetrot, Sakata Kintoki, Oberon | clears (min 103.9%) |  |  |
| 40254 | 93020109/3 | Sizuki Soujyuro, Archetype: EARTH, Oberon | clears (min 100.1%) |  |  |
| 13530 | 93030808/3 | Siegfried, Archetype: EARTH, Oberon | clears (min 102.9%) |  | Archetype: EARTH np: held:gainNp |
| 22057 | 93031000/3 | Oberon, Mélusine, Archetype: EARTH | clears (min 107.2%) |  | Archetype: EARTH np: held:gainNp |
| 36881 | 93031000/3 | Avicebron, Archetype: EARTH, Paracelsus von Hohenheim | clears (min 100.1%) |  | Archetype: EARTH np: held:gainNp |
| 28721 | 93031007/3 | Habetrot, Altria Caster, Xu Fu | clears (min 114.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 19536 | 93040101/1 | Altria Pendragon, Aesc the Rain Witch, Oberon | clears (min 106.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47645 | 93031307/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 26347 | 93031305/3 | Nitocris (Alter), Cú Chulainn, Oberon | clears (min 100.3%) |  |  |
| 32498 | 93031312/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 113.6%) |  |  |
| 30745 | 94093202/1 | Sakata Kintoki, Cnoc na Riabh Yaraändoo, Koyanskaya of Light, Oberon | clears (min 107.0%) |  |  |
| 30381 | 94090701/1 | Morgan, Aesc the Rain Witch, Oberon, Koyanskaya of Light, Wolfgang Amadeus Mozart, Arash | wave 3: wave not cleared, 4.2% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 31200 | 94095301/1 | Ashiya Douman, Altria Pendragon (Santa Alter), Sodom's Beast/Draco, Oberon | clears (min 100.0%) |  |  |
| 37673 | 94086601/1 | Koyanskaya of Dark, Altera, Jinako Carigiri, Oberon | clears (min 100.7%) |  |  |
| 21211 | 94089602/1 | Koyanskaya of Dark, Bedivere, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 19499 | 94086602/1 | Chen Gong, Hijikata Toshizo, Oberon, Koyanskaya of Light | wave 1: no servant in slot 1 |  |  |
| 25584 | 93040210/3 | Archetype: EARTH, Cú Chulainn, Avicebron | clears (min 102.2%) |  | Archetype: EARTH np: held:gainNp |
| 42098 | 93040201/3 | Mélusine, Xu Fu, Altria Caster | clears (min 189.9%) |  | Mélusine s2: cond:gainStar; Xu Fu s3: held:npDmgUp held:gainNp |
| 48174 | 94066107/1 | Archetype: EARTH, Gilgamesh, Oberon | clears (min 103.0%) |  | Archetype: EARTH np: held:gainNp |
| 20947 | 94067644/1 | Altria Pendragon, Koyanskaya of Light, Oberon | clears (min 106.9%) |  |  |
| 19646 | 94077821/1 | Iyo, Altria Caster, Wu Zetian (Caster), Altria Caster | wave 3: wave not cleared, 8.5% HP left |  |  |
| 25907 | 94080110/1 | Miyamoto Musashi, Zhuge Liang (Lord El-Melloi II), Arash, Koyanskaya of Dark, Oberon | clears (min 102.9%) |  |  |
| 23422 | 94083707/1 | Archetype: EARTH, Koyanskaya of Dark, Oberon, Martha (Santa) | clears (min 104.0%) |  | Archetype: EARTH np: held:gainNp |
| 24957 | 94083707/1 | Archetype: EARTH, Penthesilea, Merlin, Oberon | clears (min 113.5%) |  | Archetype: EARTH np: held:gainNp |
| 35696 | 94083707/1 | Tenochtitlan, Archetype: EARTH, Merlin, Oberon | clears (min 106.6%) |  | Tenochtitlan s2: cond:defDown; Archetype: EARTH np: held:gainNp |
| 21474 | 94083714/1 | Archetype: EARTH, Sodom's Beast/Draco, Altria Caster, Oberon | clears (min 101.1%) |  | Archetype: EARTH np: held:gainNp |
| 14774 | 94083714/1 | Nero Claudius (Bride), Chen Gong, Altria Caster, Leonardo da Vinci (Ruler), William Shakespeare, Paracelsus von Hohenheim | wave 2: f1 NP gauge below 100% |  |  |
| 31490 | 94083706/1 | David, Archetype: EARTH, Oberon | clears (min 100.5%) |  | Archetype: EARTH np: held:gainNp |
| 30837 | 94083720/1 | Charlotte Corday (Caster), Cú Chulainn, Oberon | wave 1: wave not cleared, 33.3% HP left |  |  |
| 23684 | 94091022/1 | Sodom's Beast/Draco, Altria Caster, Ashiya Douman, Oberon | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 23916 | 94091032/1 | Altria Pendragon, Medusa, Oberon | clears (min 102.4%) |  |  |
| 29643 | 94092809/1 | Morgan, Altria Caster, Altria Caster, Oberon | clears (min 102.9%) |  |  |
| 24975 | 94091101/1 | Nemo (Santa), Xu Fu, Altria Caster | clears (min 134.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 24351 | 94091062/1 | Ibuki-Douji (Berserker), Xuanzang Sanzang, Oberon | clears (min 100.7%) |  |  |
| 56498 | 94139105/1 | Sakata Kintoki, Abigail Williams (Summer), Oberon | clears (min 100.0%) |  |  |
| 56505 | 94139105/1 | Hijikata Toshizo, Chen Gong, Oberon | wave 1: no servant in slot 0 |  |  |
| 62690 | 94139105/1 | Cnoc na Riabh Yaraändoo, Jeanne d'Arc (Alter), Oberon | clears (min 100.7%) |  |  |
| 70588 | 94139105/1 | Phantasmoon, Nitocris (Alter), Oberon | wave 1: wave not cleared, 51.8% HP left |  | Phantasmoon np: held:gainNp |
| 56018 | 94139008/1 | Baobhan Sith, Cait Cú MikoCer, Oberon | clears (min 106.5%) |  | Baobhan Sith s3: func:gainHpFromTargets; Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp |
| 53606 | 94138609/1 | Archetype: EARTH, Sitonai, Oberon | clears (min 101.0%) |  | Sitonai s3: held:atkUp; Archetype: EARTH np: held:gainNp |
| 11455 | 94073811/1 | Katsushika Hokusai (Saber), Altria Caster, Altria Caster, Oberon | clears (min 142.3%) |  |  |
| 23217 | 94087110/1 | Nikola Tesla, Koyanskaya of Light, Koyanskaya of Light, Scáthach-Skadi (Ruler) | clears (min 104.3%) |  | Nikola Tesla s2: rate:npDmgUp |
| 35778 | 94087110/1 | Ptolemaîos, Bartholomew Roberts, Pope Johanna, Altria Caster | clears (min 103.5%) |  |  |
| 20119 | 94087109/1 | Xu Fu, Senji Muramasa, Altria Caster | clears (min 101.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 25870 | 94090209/1 | Merlin, Zhuge Liang (Lord El-Melloi II), Archetype: EARTH, Oberon | clears (min 105.5%) |  |  |
| 22253 | 94090310/1 | Koyanskaya of Light, Altria Pendragon (Santa Alter), Paul Bunyan, Oberon | clears (min 100.7%) |  |  |
| 14498 | 94088110/1 | Mélusine, Chloe von Einzbern, Altria Caster | clears (min 101.1%) |  |  |
| 33670 | 94090208/1 | Aesc the Rain Witch, Altria Caster, Oberon | clears (min 103.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 52537 | 94090208/1 | Habetrot, Sakata Kintoki (Rider), Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 111.1%) |  |  |
| 33029 | 94095821/1 | Koyanskaya of Light, Cú Chulainn | clears (min 114.6%) |  |  |
| 37029 | 94096911/1 | Aesc the Rain Witch, Altria Caster, Leonardo da Vinci (Ruler), Altria Caster | clears (min 100.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 67674 | 94097714/1 | Ibuki-Douji (Berserker), Xu Fu, Altria Caster | clears (min 100.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 49984 | 94101309/1 | Sieg, Altria Caster, Altria Caster, Oberon | clears (min 111.7%) |  |  |
| 50356 | 94101309/1 | Altria Caster, Altria Caster, Gilgamesh | clears (min 100.4%) |  |  |
| 51769 | 94136714/1 | Ptolemaîos, Altria Caster, Koyanskaya of Light | clears (min 100.8%) |  |  |
| 63542 | 94143917/1 | Billy the Kid, Louhi, Scáthach-Skadi (Ruler), Oberon | wave 3: wave not cleared, 0.0% HP left |  |  |
| 64171 | 94143912/1 | Aesc the Rain Witch, Cú Chulainn, Koyanskaya of Light | wave 1: wave not cleared, 2.8% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 63366 | 94143913/1 | Scáthach-Skadi (Ruler), Voyager, Scáthach-Skadi (Ruler) | clears (min 102.4%) |  | Voyager np: held:gainNp |
| 25001 | 94088725/1 | Chloe von Einzbern, Mélusine, Oberon, Koyanskaya of Light | clears (min 103.2%) |  |  |
| 70778 | 94100120/1 | Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler), Chloe von Einzbern, Oberon | clears (min 103.5%) |  |  |
| 49753 | 93000512/3 | Ryougi Shiki (Saber), Koyanskaya of Dark, Aesc the Rain Witch | clears (min 101.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 27521 | 93020103/3 | Percival, Xu Fu, Altria Caster | clears (min 136.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37330 | 93030503/3 | Koyanskaya of Dark, Koyanskaya of Dark, Aesc the Rain Witch | clears (min 116.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 28541 | 93030601/3 | Ortlinde, Xu Fu, Altria Caster | clears (min 121.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37332 | 93040101/1 | Ryougi Shiki (Saber), Sessyoin Kiara (Moon Cancer), Altria Caster, Ibuki-Douji | wave 2: f1 NP gauge below 100% |  | Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp |
| 38109 | 93031307/3 | Cú Chulainn, William Shakespeare, Koyanskaya of Light | clears (min 140.3%) |  |  |
| 14246 | 93031316/3 | Tezcatlipoca, Hildr, Tezcatlipoca | clears (min 105.9%) |  |  |
| 27431 | 94093202/1 | Koyanskaya of Light, Jeanne d'Arc Alter (Berserker), Koyanskaya of Light, Oberon | clears (min 100.3%) |  |  |
| 30806 | 94093202/1 | Altria Caster, Altria Caster, Sima Yi (Reines), Lady Avalon | clears (min 101.3%) |  |  |
| 31990 | 93040103/1 | Ashiya Douman, Oberon, Oberon | clears (min 100.0%) |  |  |
| 41154 | 93040103/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster | clears (min 101.0%) |  |  |
| 66348 | 93040103/1 | Ortlinde, Altria Caster, Bedivere, Lady Avalon | clears (min 100.4%) |  |  |
| 21234 | 94090701/1 | Ozymandias, Koyanskaya of Dark, Wu Zetian (Caster), Oberon | wave 2: wave not cleared, 0.8% HP left |  | Ozymandias s2: rate:atkUp |
| 36779 | 94095301/1 | Ibuki-Douji (Berserker), Carmilla, Altria Caster, Oberon | clears (min 107.5%) |  |  |
| 48656 | 94095301/1 | Carmilla, Larva/Tiamat, Ashiya Douman, Oberon | wave 2: wave not cleared, 0.3% HP left |  |  |
| 69061 | 94093201/1 | Sodom's Beast/Draco, Altria Caster, Arash, Tamamo-no-Mae, Oberon | clears (min 100.2%) |  |  |
| 11786 | 93040105/1 | Ashiya Douman, Charles-Henri Sanson, Oberon, Oberon | clears (min 100.0%) |  |  |
| 37675 | 94086601/1 | Karna (Santa), Tezcatlipoca, Scáthach-Skadi (Ruler), Altria Caster | clears (min 100.7%) |  |  |
| 31307 | 94089602/1 | Siegfried, Ashiya Douman, Koyanskaya of Dark, Oberon | clears (min 100.0%) |  |  |
| 49684 | 94089602/1 | Nitocris, Altria Caster, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 36956 | 93040102/1 | Kriemhild, Gilgamesh, Tamamo-no-Mae, Oberon | clears (min 101.6%) |  |  |
| 64109 | 94137202/1 | Tenochtitlan (Moon Cancer), Scáthach-Skadi (Ruler), Cnoc na Riabh Yaraändoo, Oberon | clears (min 100.4%) |  |  |
| 23392 | 94089601/1 | Archetype: EARTH, Elisa the Nine-Tattooed Dragon, Oberon | clears (min 102.6%) |  | Archetype: EARTH np: held:gainNp |
| 33748 | 94089601/1 | Aesc the Rain Witch, Koyanskaya of Dark, Oberon, Elisa the Nine-Tattooed Dragon | clears (min 102.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 50484 | 94137201/1 | Mélusine, Elisa the Nine-Tattooed Dragon, Koyanskaya of Dark, Oberon | clears (min 105.2%) |  |  |
| 32974 | 94066103/1 | Oberon, Larva/Tiamat, Mélusine | clears (min 107.4%) |  |  |
| 54192 | 94066103/1 | Koyanskaya of Dark, Aesc the Rain Witch, Chen Gong, Gilgamesh, Xuanzang Sanzang, Miyu Edelfelt | wave 3: b0 NP gauge below 100% |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 49515 | 94061630/1 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 107.4%) |  |  |
| 55703 | 94066105/1 | Taigong Wang, Ishtar (Rider), Tezcatlipoca | clears (min 111.2%) |  |  |
| 40054 | 94066105/1 | Habetrot, Altria Caster, Paracelsus von Hohenheim | clears (min 101.1%) |  |  |
| 71493 | 94066105/1 | Altria Caster, Habetrot, Ereshkigal | clears (min 101.2%) |  | Ereshkigal np: cond:deathUp |
| 77208 | 94066106/1 | Gilgamesh, Scheherazade, Altria Caster | clears (min 101.2%) |  |  |
| 20235 | 94066509/1 | Morgan, Elisabeth Báthory (Cinderella), Oberon, Koyanskaya of Light | clears (min 107.7%) |  |  |
| 14472 | 94077814/1 | Ibuki-Douji (Berserker), Altria Pendragon (Archer), Altria Caster, Altria Caster | clears (min 107.2%) |  |  |
| 19913 | 94077807/1 | Fionn mac Cumhaill, Altria Caster, Altria Caster, Oberon | clears (min 101.0%) |  |  |
| 19566 | 94077807/1 | Lady Avalon, Ibuki-Douji (Berserker), Altria Caster, Oberon | clears (min 105.3%) |  |  |
| 12958 | 94077813/1 | Thrúd, Altria Caster, Altria Caster, Oberon | clears (min 125.3%) |  |  |
| 20634 | 94077813/1 | Hildr, Altria Caster, Altria Caster, Oberon | clears (min 133.7%) |  |  |
| 29754 | 94081910/1 | Altria Caster, Oberon, Hephaistíon, Altria Caster | clears (min 101.3%) |  |  |
| 25501 | 94083713/1 | Oberon, Cú Chulainn (Prototype), Koyanskaya of Dark | wave 3: wave not cleared, 0.6% HP left |  |  |
| 29107 | 94083706/1 | Arash, Oberon, Baobhan Sith | clears (min 102.6%) |  |  |
| 23476 | 94081909/1 | Thrúd, Euryale, Altria Caster, Altria Caster | clears (min 100.9%) |  |  |
| 28911 | 94081909/1 | Koyanskaya of Dark, Ozymandias, Koyanskaya of Dark | clears (min 105.1%) |  | Ozymandias s2: rate:atkUp |
| 23758 | 94091022/1 | Altria Caster, Altria Pendragon, Oberon | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 63019 | 94139105/1 | Nitocris (Alter), Phantasmoon, Phantasmoon | wave 1: wave not cleared, 66.0% HP left |  | Phantasmoon np: held:gainNp |
| 56356 | 94139009/1 | Louhi, Phantasmoon, Oberon | wave 2: wave not cleared, 13.2% HP left |  | Phantasmoon np: held:gainNp |
| 65672 | 94139009/1 | Tenochtitlan, Scáthach-Skadi, Scáthach-Skadi (Ruler), Oberon | clears (min 103.4%) |  | Tenochtitlan s2: cond:defDown |
| 66681 | 94138609/1 | Edmond Dantès, Monte Cristo, Scáthach-Skadi (Ruler) | wave 1: wave not cleared, 0.0% HP left |  |  |
| 25388 | 94087109/1 | Koyanskaya of Light, Altria Pendragon (Alter), Oberon | clears (min 213.4%) |  |  |
| 26605 | 94090209/1 | Demon King Nobunaga, Koyanskaya of Light, Koyanskaya of Light, Oberon | wave 2: wave not cleared, 32.3% HP left |  | Demon King Nobunaga s1: cond:atkUp |
| 27633 | 94088110/1 | Mélusine, Gilgamesh, Scáthach-Skadi (Ruler) | clears (min 120.0%) |  |  |
| 58024 | 94091610/1 | Kama (Avenger), Altria Caster, Chloe von Einzbern | clears (min 140.8%) |  | Kama (Avenger) s3: cond:powerUp |
| 64715 | 94095710/1 | Aozaki Aoko, Tezcatlipoca, Tezcatlipoca | wave 2: f0 has no NP we model |  |  |
| 37387 | 94096911/1 | Altria Caster, Ibuki-Douji (Berserker), Altria Caster | clears (min 104.4%) |  |  |
| 37419 | 94097715/1 | Sodom's Beast/Draco, Larva/Tiamat, Altria Caster | clears (min 102.7%) |  |  |
| 37985 | 94097715/1 | Sodom's Beast/Draco, Tamamo-no-Mae, Koyanskaya of Light, Koyanskaya of Dark | clears (min 107.0%) |  |  |
| 57735 | 94097715/1 | Sodom's Beast/Draco, Tamamo-no-Mae, Tezcatlipoca, Koyanskaya of Dark | clears (min 101.5%) |  |  |
| 42248 | 94099812/1 | Tezcatlipoca, Jeanne d'Arc (Alter), Merlin, Oberon | clears (min 100.5%) |  |  |
| 38437 | 94098809/1 | Gilgamesh, Nemo (Santa), Sakamoto Ryouma, Oberon | clears (min 124.1%) |  |  |
| 66604 | 94101309/1 | Oberon, Sizuki Soujyuro, Ashiya Douman | wave 2: no servant in slot 1 |  |  |
| 59302 | 94136714/1 | Arash, Sugitani Zenjubou, Chloe von Einzbern, Koyanskaya of Dark, Cnoc na Riabh Yaraändoo, Oberon | wave 2: f2 skill 1 is on cooldown |  |  |
| 63547 | 94136714/1 | Oda Nobunaga, Oda Nobukatsu, Arash, Koyanskaya of Light, Koyanskaya of Light, Oberon | clears (min 106.6%) |  |  |
| 63570 | 94143917/1 | Miyamoto Musashi (Berserker), Altria Caster, Altria Caster | clears (min 104.5%) |  | Miyamoto Musashi (Berserker) s2: buff:multiattack cond:powerUp |
| 63619 | 94143917/1 | Kukulcan, Koyanskaya of Light, Koyanskaya of Light, Oberon | clears (min 125.7%) |  |  |
| 65016 | 94143917/1 | Altria Caster, Aozaki Aoko, Altria Caster, Oberon, Arash | wave 1: f1 has no NP we model |  |  |
| 90464 | 94143912/1 | Cú Chulainn, Koyanskaya of Light | clears (min 118.0%) |  |  |
| 63659 | 94143913/1 | Valkyrie, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 139.7%) |  |  |
| 26756 | 94088725/1 | Hephaistíon, Lady Avalon, Nitocris, Oberon | clears (min 100.0%) |  |  |
| 44205 | 94088720/1 | Siegfried, Utsumi Erice (Avenger), Cnoc na Riabh Yaraändoo, Oberon | clears (min 100.0%) |  |  |
| 39219 | 94100105/1 | Nitocris, Mélusine, Ashiya Douman | clears (min 100.0%) |  |  |
| 39215 | 94100105/1 | Archetype: EARTH, Ryougi Shiki (Assassin), Ashiya Douman | clears (min 100.0%) |  |  |
| 39293 | 94100105/1 | Ashiya Douman, Nitocris, Kuonji Alice | clears (min 100.0%) |  |  |
| 39515 | 94100105/1 | Nitocris, Koyanskaya of Light, Koyanskaya of Light | clears (min 100.0%) |  |  |
| 44456 | 94088730/1 | Aesc the Rain Witch, Altria Caster, Lady Avalon, Wu Zetian (Caster) | wave 3: wave not cleared, 17.2% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 40070 | 94100130/1 | Koyanskaya of Dark, Ozymandias, Koyanskaya of Dark | clears (min 101.3%) |  | Ozymandias s2: rate:atkUp |
| 39534 | 94100115/1 | Nero Claudius, Nero Claudius (Bride), Altria Caster, Oberon | clears (min 100.8%) |  | Nero Claudius s2: rate:atkUp |
| 108170 | 94163500/1 | Sakata Kintoki (Rider), Scáthach-Skadi (Ruler) | clears (min 113.3%) |  |  |
| 58145 | 93000512/3 | Mélusine, Chloe von Einzbern, Altria Caster | clears (min 114.1%) |  | Mélusine s2: cond:gainStar |
| 25436 | 93000509/3 | Paracelsus von Hohenheim, Hephaistíon, Oberon | clears (min 110.7%) |  |  |
| 37163 | 93000609/3 | Avicebron, Sakata Kintoki (Rider), Scáthach-Skadi (Ruler) | clears (min 101.8%) |  |  |
| 54421 | 93020109/3 | Louhi, Sakata Kintoki (Rider), Oberon | clears (min 100.3%) |  |  |
| 22563 | 93020110/3 | Durgā, Bhīma, Altria Caster | wave 3: wave not cleared, 13.1% HP left |  | Bhīma s3: trigger:attackAfterFunction; Bhīma np: func:damageNp:extra |
| 30179 | 93020403/3 | Aesc the Rain Witch, Altria Pendragon (Santa Alter), Koyanskaya of Dark | clears (min 103.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32512 | 93030603/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 108.1%) |  |  |
| 47122 | 93030813/3 | Thrúd, Altria Caster, Xu Fu | clears (min 106.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 20921 | 93031003/3 | Tezcatlipoca, Cú Chulainn, Tezcatlipoca | clears (min 104.2%) |  | Cú Chulainn s1: cond:atkUp |
| 30677 | 93031210/3 | Habetrot, Morgan, Oberon | clears (min 100.1%) |  |  |
| 48449 | 93031203/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.8%) |  |  |
| 35611 | 93040101/1 | Medea, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 33626 | 93031311/3 | Aesc the Rain Witch, Altria Caster, Zhuge Liang (Lord El-Melloi II) | clears (min 102.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 27321 | 93031302/3 | Altria Caster, Hildr, Xu Fu | clears (min 143.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 29806 | 94093202/1 | Sakata Kintoki, Queen Medb, Cnoc na Riabh Yaraändoo, Oberon | wave 1: f1 cannot use skills (seal / stun) |  |  |
| 62192 | 94093202/1 | Sima Yi (Reines), Mysterious Heroine X (Alter), Scáthach-Skadi (Ruler), Oberon | clears (min 100.1%) |  |  |
| 59541 | 94093201/1 | Tezcatlipoca, Mysterious Heroine X (Alter), Scáthach-Skadi (Ruler), Altria Caster | clears (min 107.0%) |  |  |
| 81615 | 94093201/1 | "First Hassan", Phantasmoon, Ereshkigal, Oberon | wave 1: wave not cleared, 81.1% HP left |  | "First Hassan" s1: cond:cardUp; Ereshkigal np: cond:deathUp |
| 31224 | 94095302/1 | Jeanne d'Arc (Alter), Abigail Williams (Summer), Oberon | clears (min 101.2%) |  |  |
| 38878 | 94100502/1 | Altria Caster, Altria Caster, Lady Avalon | clears (min 102.1%) |  |  |
| 38925 | 94100502/1 | Scáthach-Skadi, Yu Mei-ren (Lancer), Oberon | clears (min 101.5%) |  |  |
| 27681 | 94089602/1 | Altria Pendragon, Ashiya Douman, Miss Crane, Oberon | clears (min 100.0%) |  | Miss Crane s1: cond:gainStar |
| 27682 | 94089602/1 | Altria Pendragon, Ashiya Douman, Koyanskaya of Dark, Oberon | clears (min 100.0%) |  |  |
| 22702 | 93040102/1 | Chen Gong, Hijikata Toshizo, Koyanskaya of Light, Oberon | wave 1: no servant in slot 1 |  |  |
| 23275 | 93040102/1 | Gilgamesh, Lady Avalon, Sodom's Beast/Draco, Oberon | clears (min 102.1%) |  |  |
| 30092 | 94086602/1 | Ryougi Shiki (Assassin), Altria Caster, Altria Caster, Oberon | clears (min 101.1%) |  |  |
| 40599 | 94089601/1 | Oberon, Aesc the Rain Witch, Himiko | clears (min 107.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48580 | 93040302/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32407 | 93040210/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 116.9%) |  |  |
| 48558 | 93040210/3 | Cú Chulainn, Avicebron, Oberon | clears (min 100.4%) |  |  |
| 30049 | 93040301/3 | Avicebron, Cú Chulainn, Oberon | clears (min 115.4%) |  |  |
| 30592 | 93040301/3 | Larva/Tiamat, Avicebron, Oberon | clears (min 106.0%) |  |  |
| 30594 | 93040301/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 114.2%) |  |  |
| 64786 | 93040311/3 | Tezcatlipoca, Sizuki Soujyuro, Tezcatlipoca | clears (min 103.3%) |  |  |
| 32979 | 94066103/1 | Larva/Tiamat, Koyanskaya of Dark, Koyanskaya of Dark | clears (min 111.8%) |  |  |
| 39870 | 94066101/1 | Nero Claudius (Bride), Mysterious Alter Ego Λ, Altria Caster, Gilgamesh | wave 3: f1 NP gauge below 100% |  | Mysterious Alter Ego Λ s3: func:gainNpFromTargets |
| 40147 | 94066105/1 | Taigong Wang, Habetrot, Archetype: EARTH | clears (min 100.1%) |  | Archetype: EARTH np: held:gainNp |
| 58279 | 94066104/1 | Bartholomew Roberts, Tezcatlipoca, Tezcatlipoca | clears (min 103.9%) |  |  |
| 24220 | 94067634/1 | Taigong Wang, Ashiya Douman, Oberon | clears (min 109.2%) |  |  |
| 49484 | 94076311/1 | Chloe von Einzbern, Elisa the Nine-Tattooed Dragon, Altria Caster, Oberon | clears (min 100.2%) |  |  |
| 11300 | 94072809/1 | Morgan, Oberon, Koyanskaya of Dark | wave 1: wave not cleared, 1.3% HP left |  |  |
| 12957 | 94077806/1 | Thrúd, Altria Caster, Altria Caster, Zhuge Liang (Lord El-Melloi II) | clears (min 107.1%) |  |  |
| 12741 | 94077807/1 | Paracelsus von Hohenheim, Chen Gong, Altria Caster, Xu Fu, Oberon, Altria Caster | clears (min 102.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 26396 | 94080110/1 | Iyo, Altria Caster, Altria Caster, Oberon | clears (min 101.4%) |  |  |
| 27295 | 94080109/1 | Habetrot, Sakata Kintoki (Rider), Altria Caster, Oberon | clears (min 102.0%) |  |  |
| 24877 | 94083714/1 | Tezcatlipoca, Altria Caster, Lady Avalon, Jinako Carigiri | clears (min 100.2%) |  |  |
| 12751 | 94083714/1 | Altria Caster, Chen Gong, Altria Caster, Mash Kyrielight, Oberon, Martha (Santa) | wave 2: f1 NP gauge below 100% |  |  |
| 30251 | 94081910/1 | Vlad III, Oberon, Altria Caster, Altria Caster | clears (min 100.2%) |  |  |
| 34217 | 94083713/1 | Gilgamesh, Oberon, Chloe von Einzbern | clears (min 100.6%) |  |  |
| 34547 | 94083706/1 | Tawara Touta, Chloe von Einzbern, Oberon, Illyasviel von Einzbern, Katou "Black Kite" Danzo, Fuuma "Evil-wind" Kotarou | clears (min 106.1%) |  |  |
| 11686 | 94083720/1 | Charlotte Corday (Caster), Larva/Tiamat, Oberon | wave 1: wave not cleared, 22.2% HP left |  |  |
| 11688 | 94083720/1 | Charlotte Corday (Caster), Avicebron, Oberon | wave 1: wave not cleared, 31.4% HP left |  |  |
| 32824 | 94083720/1 | Shuten-Douji (Caster), Archetype: EARTH, Oberon | clears (min 103.2%) |  | Archetype: EARTH np: held:gainNp |
| 13166 | 94081909/1 | Koyanskaya of Dark, Mélusine, Oberon | clears (min 102.7%) |  |  |
| 37875 | 94088911/1 | Koyanskaya of Light, Koyanskaya of Dark, Aesc the Rain Witch, Oberon | clears (min 100.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 28954 | 94088911/1 | Vlad III, Xu Fu, Altria Caster, Altria Caster | clears (min 100.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 39626 | 94088910/1 | Altria Caster, Altria Caster, Mordred (Rider) | clears (min 102.5%) |  |  |
| 50556 | 94091012/1 | Ptolemaîos, James Moriarty, Oberon | clears (min 102.2%) |  |  |
| 50558 | 94091012/1 | James Moriarty, Ibuki-Douji (Berserker), Ptolemaîos | clears (min 101.2%) |  |  |
| 45633 | 94091032/1 | Sodom's Beast/Draco, Altria Pendragon, Oberon | clears (min 107.7%) |  |  |
| 52962 | 94091032/1 | Medusa, Karna (Santa), Oberon | clears (min 109.1%) |  |  |
| 53041 | 94091032/1 | Tenochtitlan, Altria Caster, Altria Caster | clears (min 100.0%) |  | Tenochtitlan s2: cond:defDown |
| 54554 | 94091032/1 | Oberon, Bedivere, Penthesilea | clears (min 106.0%) |  |  |
| 37441 | 94091072/1 | Sodom's Beast/Draco, Tenochtitlan, Altria Caster | clears (min 109.1%) |  | Tenochtitlan s2: cond:defDown |
| 59318 | 94092808/1 | Euryale, Gilgamesh, Oberon | clears (min 100.5%) |  |  |
| 59486 | 94092808/1 | Euryale, Ishtar, Arash, Oberon | clears (min 113.9%) |  | Ishtar s2: rate:mark |
| 60652 | 94092808/1 | Archetype: EARTH, Altria Pendragon (Archer), Oberon | clears (min 100.2%) |  | Archetype: EARTH np: held:gainNp |
| 54485 | 94091101/1 | Nemo (Santa), Xu Fu, Altria Caster | clears (min 117.6%) |  | Nemo (Santa) s1: held:atkUp; Xu Fu s3: held:npDmgUp held:gainNp |
| 24322 | 94091062/1 | Koyanskaya of Light, Cú Chulainn, Koyanskaya of Light | clears (min 101.6%) |  |  |
| 55517 | 94091062/1 | Altria Caster, Eric Bloodaxe, Chen Gong, Attila the San(ta) | wave 3: f2 NP gauge below 100% |  |  |
| 56486 | 94139105/1 | Phantasmoon, Martha (Santa), Merlin, Oberon | wave 1: wave not cleared, 29.0% HP left |  | Phantasmoon np: held:gainNp |
| 56375 | 94139009/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster, Zhuge Liang (Lord El-Melloi II) | clears (min 100.9%) |  |  |
| 56392 | 94139009/1 | Phantasmoon, Jeanne d'Arc Alter Santa Lily, Merlin, Oberon | wave 2: wave not cleared, 6.1% HP left |  |  |
| 84739 | 94139009/1 | Altria Caster, Ereshkigal, Chloe von Einzbern, Lady Avalon | clears (min 100.4%) |  | Ereshkigal np: cond:deathUp |
| 56028 | 94139008/1 | Louhi, Phantasmoon, Oberon | wave 3: wave not cleared, 4.9% HP left |  | Phantasmoon np: held:gainNp |
| 55884 | 94139008/1 | Baobhan Sith, Louhi, Gilgamesh, Oberon | wave 1: wave not cleared, 2.1% HP left |  | Baobhan Sith s3: func:gainHpFromTargets |
| 72865 | 94138650/1 | Gilgamesh, Nemo (Santa), Altria Caster | clears (min 103.5%) |  | Nemo (Santa) s1: held:atkUp |
| 30730 | 94073811/1 | Altria Caster, Katsushika Hokusai (Saber), Altria Caster, Oberon | clears (min 104.3%) |  |  |
| 28379 | 94069712/1 | Helena Blavatsky, Xuanzang Sanzang, Oberon | clears (min 104.0%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 11887 | 94074711/1 | Altria Caster, Iyo, Altria Caster, Oberon | clears (min 101.5%) |  |  |
| 21731 | 94087110/1 | Koyanskaya of Light, Gilgamesh, Koyanskaya of Light, Oberon | clears (min 103.2%) |  |  |
| 30368 | 94087110/1 | Nero Claudius (Bride), Koyanskaya of Light, Archetype: EARTH, Scáthach-Skadi (Ruler) | clears (min 106.9%) |  | Archetype: EARTH np: held:gainNp |
| 38691 | 94087109/1 | Ibuki-Douji (Berserker), Bedivere, Altria Caster, Oberon | clears (min 110.6%) |  |  |
| 26380 | 94090209/1 | Altria Caster, Kukulcan, Altria Caster, Oberon | clears (min 136.1%) |  |  |
| 36369 | 94088110/1 | Mélusine, Gilgamesh, Xu Fu | clears (min 100.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 38500 | 94088110/1 | Scáthach-Skadi (Ruler), Jinako Carigiri, Scáthach-Skadi (Ruler) | clears (min 111.9%) |  |  |
| 51698 | 94091610/1 | Edmond Dantès, Scáthach-Skadi (Ruler), Zhuge Liang (Lord El-Melloi II) | clears (min 106.9%) |  |  |
| 58210 | 94091609/1 | Odysseus, Gilgamesh, Altria Caster, Yui Shousetsu | clears (min 101.1%) |  |  |
| 33027 | 94095821/1 | Oberon, Jeanne d'Arc (Alter), Mélusine | clears (min 102.7%) |  |  |
| 38061 | 94096911/1 | Arash, Jeanne d'Arc Alter (Berserker), Oberon, Cnoc na Riabh Yaraändoo, Oberon | clears (min 102.8%) |  |  |
| 34502 | 94096910/1 | Medusa, Oberon, Oberon | clears (min 101.8%) |  |  |
| 37983 | 94097715/1 | Sodom's Beast/Draco, Larva/Tiamat, Altria Caster, Koyanskaya of Dark | clears (min 100.8%) |  |  |
| 51814 | 94097715/1 | Altria Caster, Gilgamesh, Tezcatlipoca | clears (min 102.1%) |  |  |
| 55086 | 94097714/1 | Mélusine, Altria Caster, Xu Fu | clears (min 105.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 42497 | 94099812/1 | Habetrot, Murasaki Shikibu (Rider), Pope Johanna, Altria Caster | clears (min 102.2%) |  |  |
| 42337 | 94099812/1 | Sodom's Beast/Draco, Habetrot, Altria Caster, Cnoc na Riabh Yaraändoo | wave 1: wave not cleared, 4.8% HP left |  |  |
| 41897 | 94099811/1 | Oberon, Beni-Enma, Kukulcan | clears (min 101.2%) |  |  |
| 71485 | 94099811/1 | Archetype: EARTH, Ibuki-Douji (Berserker), Altria Caster | clears (min 102.6%) |  | Archetype: EARTH np: held:gainNp |
| 50003 | 94101309/1 | Ashiya Douman, Oberon, Izumo-no-Okuni | clears (min 100.0%) |  |  |
| 51604 | 94136714/1 | Altria Caster, Arash, Altria Caster, Oberon, Bartholomew Roberts, Chloe von Einzbern | wave 2: b0 NP gauge below 100% |  |  |
| 51538 | 94136714/1 | Ibuki-Douji (Berserker), Lady Avalon, Altria Caster | clears (min 100.4%) |  |  |
| 51358 | 94136713/1 | Hephaistíon, Oberon, Altria Caster | clears (min 113.2%) |  |  |
| 51650 | 94136713/1 | Mélusine, Oberon, Altria Caster | clears (min 107.9%) |  |  |
| 12222 | 94074420/1 | Oberon, Arash, Nitocris | not built: quest: unsupported quest: wave 3 清少納言 passive: buff wavestartFunction |  |  |
| 23592 | 94088705/1 | Nitocris, Robin Hood, Altria Caster, Oberon | wave 2: wave not cleared, 89.8% HP left |  |  |
| 43830 | 94088710/1 | Ibuki-Douji (Berserker), Altria Caster, Lady Avalon, Oberon | clears (min 101.3%) |  |  |
| 39944 | 94100105/1 | Kuonji Alice, Ashiya Douman, Ashiya Douman | clears (min 100.0%) |  |  |
| 39313 | 94100110/1 | Nero Claudius (Bride), Ptolemaîos, Altria Caster, Yui Shousetsu | clears (min 103.5%) |  |  |
| 40002 | 94100130/1 | Mélusine, Koyanskaya of Dark, Oberon | clears (min 105.8%) |  |  |
| 40010 | 94100130/1 | Archetype: EARTH, Minamoto-no-Raikou/Ushi Gozen, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 104.2%) |  | Archetype: EARTH np: held:gainNp |
| 47769 | 93000007/3 | Paracelsus von Hohenheim, Cú Chulainn, Avicebron | clears (min 100.2%) |  |  |
| 25479 | 93000601/3 | Cú Chulainn, Hephaistíon, Oberon | clears (min 120.9%) |  |  |
| 64128 | 93000606/3 | Sieg, Altria Caster, Xu Fu | clears (min 104.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48793 | 93000612/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 101.1%) |  |  |
| 12028 | 93000613/3 | Penthesilea, Oberon, Oberon | clears (min 109.2%) |  |  |
| 32109 | 93000614/3 | Tezcatlipoca, Tezcatlipoca, Altria Pendragon (Alter) | clears (min 108.9%) |  |  |
| 31997 | 93020204/3 | Tezcatlipoca, Tezcatlipoca, Bedivere | clears (min 110.3%) |  |  |
| 42144 | 93020103/3 | Mary Anning, Altria Caster, Altria Caster | clears (min 124.8%) |  |  |
| 48069 | 93020106/3 | Cú Chulainn, Koyanskaya of Light, Nero Claudius (Bride) | wave 3: wave not cleared, 0.1% HP left |  |  |
| 40139 | 93020402/3 | Archetype: EARTH, Sakata Kintoki (Rider), Oberon | clears (min 104.1%) |  | Archetype: EARTH np: held:gainNp |
| 48126 | 93020402/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.1%) |  |  |
| 13621 | 93020408/3 | Cú Chulainn, Oberon, Archetype: EARTH | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 26036 | 93020307/3 | Archetype: EARTH, Utsumi Erice (Avenger), Oberon | clears (min 101.8%) |  |  |
| 21881 | 93030311/3 | Tezcatlipoca, Tezcatlipoca, Gilgamesh | clears (min 102.9%) |  |  |
| 21868 | 93030503/3 | Tezcatlipoca, Tezcatlipoca, Chacha | wave 3: wave not cleared, 3.3% HP left |  | Chacha s3: cond:defDown |
| 30010 | 93030503/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 116.5%) |  |  |
| 37816 | 93030509/3 | Mélusine, Bartholomew Roberts, Oberon | clears (min 100.2%) |  |  |
| 32515 | 93030609/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 159.1%) |  |  |
| 22692 | 93030703/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 118.2%) |  |  |
| 36872 | 93031000/3 | Habetrot, Archetype: EARTH, Paracelsus von Hohenheim | clears (min 103.9%) |  | Archetype: EARTH np: held:gainNp |
| 32519 | 93030711/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 165.6%) |  |  |
| 48386 | 93030813/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.3%) |  |  |
| 14206 | 93031014/3 | Durgā, Altria Caster, Xu Fu | clears (min 105.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32533 | 93031007/3 | Tezcatlipoca, Taigong Wang, Arjuna (Alter) | clears (min 103.1%) |  |  |
| 44499 | 93031010/3 | Avicebron, Archetype: EARTH, Ashiya Douman | wave 1: wave not cleared, 7.3% HP left |  |  |
| 22067 | 93031008/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 101.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 22120 | 93031005/3 | Oberon, Aesc the Rain Witch, Koyanskaya of Dark | clears (min 111.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 36035 | 93031307/3 | Nitocris, Habetrot, Archetype: EARTH | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 11807 | 93031305/3 | Archetype: EARTH, Oberon, Koyanskaya of Dark | clears (min 104.5%) |  | Archetype: EARTH np: held:gainNp |
| 28557 | 93031305/3 | Sieg, Xu Fu, Altria Caster | clears (min 111.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32542 | 93031316/3 | Tezcatlipoca, Gilgamesh, Hildr | clears (min 102.9%) |  |  |
| 48483 | 93031310/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 113.5%) |  |  |
| 48506 | 93031314/3 | Cú Chulainn, Habetrot, Oberon | clears (min 101.1%) |  |  |
| 45445 | 94093202/1 | Altria Caster, Altria Caster, Altria Caster, Lady Avalon | clears (min 100.9%) |  |  |
| 57099 | 94100501/1 | Koyanskaya of Light, Siegfried, Chloe von Einzbern, Koyanskaya of Light, Oberon | clears (min 104.8%) |  |  |
| 52586 | 93040105/1 | Ashiya Douman, Altria Caster, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 31194 | 94095302/1 | Sodom's Beast/Draco, Yui Shousetsu, Oberon | clears (min 101.0%) |  |  |
| 42926 | 94095302/1 | Archetype: EARTH, Florence Nightingale (Santa), Oberon | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 20435 | 94086601/1 | Altria Pendragon, Koyanskaya of Dark, Oberon | clears (min 102.2%) |  |  |
| 21786 | 94089602/1 | Ashiya Douman, Sodom's Beast/Draco, Oberon | clears (min 100.0%) |  |  |
| 21790 | 94089602/1 | Ashiya Douman, Jeanne d'Arc Alter (Berserker), Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.0%) |  |  |
| 31523 | 93040102/1 | Beowulf, William Shakespeare, Oberon, Bartholomew Roberts | clears (min 104.5%) |  |  |
| 25788 | 94086602/1 | Charles-Henri Sanson, Cnoc na Riabh Yaraändoo, Abigail Williams (Summer), Oberon | clears (min 100.1%) |  |  |
| 48279 | 93040302/3 | Archetype: EARTH, Cú Chulainn, Oberon | clears (min 101.6%) |  | Archetype: EARTH np: held:gainNp |
| 65955 | 93040302/3 | Larva/Tiamat, Abigail Williams (Summer), Oberon | clears (min 105.1%) |  |  |
| 58160 | 94137201/1 | Altria Caster, Chen Gong, Jeanne d'Arc Alter (Berserker), Altria Caster, Oberon, Chloe von Einzbern | clears (min 101.5%) |  |  |
| 11485 | 93040203/3 | Antonio Salieri, Altria Caster, Altria Caster | clears (min 109.4%) |  |  |
| 32543 | 93040203/3 | Taigong Wang, Larva/Tiamat, Koyanskaya of Dark | clears (min 100.2%) |  |  |
| 38673 | 93040203/3 | Habetrot, Amakusa Shirou, Oberon | clears (min 105.5%) |  |  |
| 27298 | 93040210/3 | Tawara Touta, Elisa the Nine-Tattooed Dragon, Tezcatlipoca | clears (min 112.2%) |  |  |
| 37510 | 93040210/3 | Gilgamesh, Tezcatlipoca, Hildr | clears (min 139.7%) |  |  |
| 37728 | 93040210/3 | Avicebron, Nitocris (Alter), Oberon | clears (min 110.0%) |  |  |
| 19661 | 93040207/3 | Durgā, Xu Fu, Altria Caster | clears (min 126.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 21678 | 93040207/3 | Altria Caster, Leonardo da Vinci, Koyanskaya of Dark | clears (min 103.5%) |  |  |
| 21050 | 93040208/3 | Altria Caster, Xu Fu, Hildr | clears (min 126.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 21681 | 93040209/3 | Altria Caster, Hildr, Xu Fu | clears (min 115.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 30621 | 93040304/3 | Archetype: EARTH, Morgan, Oberon | wave 2: wave not cleared, 0.4% HP left |  | Archetype: EARTH np: held:gainNp |
| 48586 | 93040304/3 | Cú Chulainn, Archetype: EARTH, Oberon | clears (min 100.6%) |  | Archetype: EARTH np: held:gainNp |
| 30631 | 93040307/3 | Xu Fu, Percival, Altria Caster | clears (min 110.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 62384 | 93040309/3 | Helena Blavatsky, Bradamante, Tezcatlipoca | clears (min 102.9%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 30410 | 93040312/3 | Monte Cristo, Mélusine, Oberon | wave 1: wave not cleared, 39.5% HP left |  |  |
| 30389 | 93040312/3 | Mélusine, Gilgamesh, Oberon | clears (min 102.8%) |  |  |
| 44819 | 93040312/3 | Koyanskaya of Dark, Don Quixote, Oberon | clears (min 101.6%) |  |  |
| 32287 | 93040310/3 | Aesc the Rain Witch, Koyanskaya of Dark, Sessyoin Kiara (Moon Cancer) | wave 3: wave not cleared, 33.1% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp |
| 49462 | 94006812/1 | Tezcatlipoca, Oberon, Cait Cú MikoCer | clears (min 102.4%) |  | Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp |
| 49343 | 94006824/1 | Habetrot, Archetype: EARTH, Altria Caster | clears (min 103.0%) |  | Archetype: EARTH np: held:gainNp |
| 49418 | 94006828/1 | Cú Chulainn, Paracelsus von Hohenheim, Oberon | clears (min 100.5%) |  |  |
| 21538 | 94061605/1 | Tezcatlipoca, Lu Bu Fengxian, Tezcatlipoca | clears (min 122.6%) |  |  |
| 78540 | 94061605/1 | Xu Fu (Avenger), Oberon, Archetype: EARTH | clears (min 113.3%) |  | Xu Fu (Avenger) np: cond:atkUp; Archetype: EARTH np: held:gainNp |
| 31218 | 94061610/1 | Voyager, Oberon, Ozymandias | clears (min 167.6%) |  | Ozymandias s2: rate:atkUp; Voyager np: held:gainNp |
| 51219 | 94066101/1 | Koyanskaya of Light, Aesc the Rain Witch, Mélusine, William Shakespeare | wave 2: wave not cleared, 5.0% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 53901 | 94066101/1 | Mélusine, Altria Pendragon (Ruler), Oberon, Jaguar Warrior, Chloe von Einzbern, Asterios | clears (min 100.3%) |  |  |
| 33696 | 94061635/1 | Sakata Kintoki, Oberon, Archetype: EARTH | clears (min 129.4%) |  | Archetype: EARTH np: held:gainNp |
| 78929 | 94066102/1 | Oberon, Altria Pendragon, Oberon | clears (min 102.9%) |  |  |
| 13751 | 94066105/1 | Taigong Wang, Habetrot, Oberon | clears (min 107.5%) |  |  |
| 77304 | 94066105/1 | Taigong Wang, Ishtar (Rider), Archetype: EARTH | clears (min 107.4%) |  |  |
| 50980 | 94066107/1 | Ishtar, Ptolemaîos, Altria Caster | clears (min 101.0%) |  | Ishtar s2: rate:mark |
| 78326 | 94066107/1 | Prince of Lan Ling, Ptolemaîos, Altria Caster | clears (min 109.9%) |  |  |
| 70855 | 94066104/1 | Arash, Zhuge Liang (Lord El-Melloi II), Tezcatlipoca, Altria Caster | clears (min 117.6%) |  |  |
| 32972 | 94066106/1 | Scáthach-Skadi (Ruler), Kuonji Alice, Scáthach-Skadi (Ruler) | clears (min 117.8%) |  |  |
| 62834 | 94066106/1 | Koyanskaya of Light, Archetype: EARTH, Aesc the Rain Witch | clears (min 120.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Archetype: EARTH np: held:gainNp |
| 77329 | 94066106/1 | Oberon, Sieg, Altria Caster | clears (min 103.0%) |  |  |
| 22617 | 94066509/1 | Taigong Wang, Oberon, Sakata Kintoki (Rider), Scáthach-Skadi | clears (min 105.0%) |  |  |
| 25072 | 94066509/1 | Taigong Wang, Scáthach-Skadi, Altria Caster, Oberon | clears (min 102.0%) |  |  |
| 20091 | 94067644/1 | Koyanskaya of Light, Koyanskaya of Dark, Oberon | clears (min 118.4%) |  |  |
| 25600 | 94067644/1 | Koyanskaya of Light, Abigail Williams, Oberon | clears (min 104.6%) |  |  |
| 12211 | 94076311/1 | Billy the Kid, Oberon, Scáthach-Skadi (Ruler), Oberon | clears (min 100.2%) |  |  |
| 39789 | 94076311/1 | Baobhan Sith, Scáthach-Skadi (Ruler), Elisa the Nine-Tattooed Dragon, Oberon | wave 3: wave not cleared, 0.1% HP left |  | Baobhan Sith s3: func:gainHpFromTargets; Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 40684 | 94076311/1 | Chloe von Einzbern, Morgan, Altria Caster, Oberon | clears (min 105.2%) |  |  |
| 19465 | 94076310/1 | Altria Caster, Ortlinde, Altria Caster | clears (min 107.2%) |  |  |
| 19670 | 94077814/1 | Arash, Chen Gong, Altria Caster, Altria Caster, Oberon, Leonardo da Vinci (Ruler) | clears (min 102.4%) |  |  |
| 21123 | 94077821/1 | Mélusine, Koyanskaya of Light, Sima Yi (Reines), Oberon | clears (min 103.8%) |  |  |
| 19746 | 94077806/1 | Ibuki-Douji (Berserker), Kama, Altria Caster | clears (min 101.3%) |  |  |
| 20475 | 94077806/1 | Ortlinde, Kama, Lady Avalon, Altria Caster | clears (min 102.2%) |  |  |
| 14811 | 94077807/1 | Mélusine, Koyanskaya of Light, Koyanskaya of Light, Oberon | wave 1: f0 NP gauge below 100% |  |  |
| 11467 | 94077820/1 | Archetype: EARTH, Baobhan Sith, Oberon | clears (min 100.8%) |  | Baobhan Sith s3: func:gainHpFromTargets; Archetype: EARTH np: held:gainNp |
| 20978 | 94077820/1 | Oberon, Koyanskaya of Dark, Koyanskaya of Dark | clears (min 105.1%) |  |  |
| 21324 | 94077820/1 | Xu Fu, Iyo, Habetrot, Altria Caster, Altria Caster, Mary Anning | clears (min 106.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 35765 | 94077820/1 | Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Arash, Scáthach-Skadi, Oberon | clears (min 100.0%) |  |  |
| 35683 | 94078610/1 | Altria Caster, Chen Gong, Karna (Santa), Oberon, Altria Caster, Mash Kyrielight | clears (min 102.5%) |  |  |
| 53843 | 94078610/1 | Scáthach-Skadi (Ruler), Chen Gong, Karna (Santa), Oberon, Altria Caster | clears (min 106.2%) |  |  |
| 14496 | 94080110/1 | Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Oberon, Scáthach-Skadi | clears (min 110.6%) |  |  |
| 26119 | 94080110/1 | Altria Caster, Chen Gong, Scáthach, Wu Zetian (Caster), Oberon | wave 2: wave not cleared, 27.8% HP left |  |  |
| 26787 | 94080109/1 | Nitocris, Vlad III, Lady Avalon, Altria Caster | clears (min 100.0%) |  |  |
| 35548 | 94083721/1 | Larva/Tiamat, Archetype: EARTH, Martha (Santa), Oberon | clears (min 100.6%) |  | Archetype: EARTH np: held:gainNp |
| 36019 | 94083721/1 | Koyanskaya of Light, Kukulcan, Koyanskaya of Light, Oberon | clears (min 102.1%) |  |  |
| 27463 | 94083707/1 | Tezcatlipoca, Archetype: EARTH, Oberon | clears (min 119.7%) |  |  |
| 24954 | 94083707/1 | Archetype: EARTH, Vlad III (EXTRA), Oberon, Martha (Santa) | wave 2: wave not cleared, 9.8% HP left |  | Archetype: EARTH np: held:gainNp |
| 51147 | 94083707/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster, Oberon | clears (min 107.8%) |  |  |
| 27798 | 94081910/1 | Gilgamesh, Arash, Ryougi Shiki (Assassin), Oberon, Oberon | clears (min 100.0%) |  |  |
| 30349 | 94081910/1 | Oberon, Hephaistíon, Altria Caster, Altria Caster | clears (min 102.7%) |  |  |
| 49015 | 94081910/1 | Euryale, Arash, Ryougi Shiki (Assassin), Oberon, Oberon | clears (min 100.0%) |  |  |
| 54059 | 94081910/1 | Altria Pendragon (Archer), Altria Caster, Altria Caster, Pope Johanna | clears (min 105.3%) |  |  |
| 33771 | 94083713/1 | Altria Pendragon (Lancer), Penthesilea, Koyanskaya of Dark | clears (min 101.7%) |  |  |
| 13898 | 94083706/1 | Ibuki-Douji (Berserker), Oberon, Oberon | clears (min 111.2%) |  |  |
| 11198 | 94083706/1 | Arash, Baobhan Sith, Oberon | clears (min 101.4%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 11226 | 94083706/1 | Koyanskaya of Dark, Oda Nobunaga, Koyanskaya of Dark | clears (min 101.5%) |  |  |
| 45819 | 94088910/1 | Altria Caster, Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler), Oberon | clears (min 109.0%) |  |  |
| 45827 | 94088910/1 | Taigong Wang, Kriemhild, Voyager | clears (min 104.0%) |  | Voyager np: held:gainNp |
| 46054 | 94088910/1 | Taigong Wang, Habetrot, Kriemhild, Cnoc na Riabh Yaraändoo | clears (min 100.1%) |  |  |
| 23630 | 94091012/1 | James Moriarty, Queen Medb, Oberon | clears (min 105.3%) |  |  |
| 54312 | 94091012/1 | Altria Caster, Ptolemaîos, Gilgamesh | clears (min 100.8%) |  |  |
| 28016 | 94091072/1 | Karna (Santa), Habetrot, Scáthach-Skadi (Ruler), Oberon | clears (min 139.9%) |  |  |
| 29740 | 94091072/1 | Ptolemaîos, Queen Medb, Oberon | clears (min 130.5%) |  |  |
| 28165 | 94092808/1 | Ptolemaîos, Lady Avalon, Altria Caster | clears (min 100.1%) |  |  |
| 46597 | 94092808/1 | Voyager, Scáthach-Skadi (Ruler), Amor (Caren), Scáthach-Skadi (Ruler) | wave 2: f2 NP gauge below 100% |  | Amor (Caren) passive: cond:atkUp; Amor (Caren) s1: func:gainNpFromTargets |
| 54807 | 94091101/1 | Habetrot, Suzuka Gozen (Vacay), Altria Caster | clears (min 106.9%) |  |  |
| 56247 | 94091101/1 | Habetrot, Attila the San(ta), Altria Caster | clears (min 121.1%) |  |  |
| 24367 | 94091062/1 | Cú Chulainn, Koyanskaya of Light, Koyanskaya of Light | clears (min 100.9%) |  |  |
| 61491 | 94093408/1 | Voyager, Tezcatlipoca, Oberon | clears (min 101.6%) |  |  |
| 56165 | 94139008/1 | Amor (Caren), Phantasmoon, Scáthach-Skadi (Ruler), Oberon | wave 2: wave not cleared, 35.3% HP left |  | Amor (Caren) passive: cond:atkUp; Amor (Caren) s1: func:gainNpFromTargets |
| 13755 | 94063912/1 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 100.6%) |  |  |
| 14020 | 94063913/1 | Altria Caster, Fionn mac Cumhaill, Altria Caster | clears (min 106.2%) |  |  |
| 19620 | 94065570/1 | Elisabeth Báthory, Mecha Eli-chan, Oberon | clears (min 113.8%) |  |  |
| 26651 | 94068911/1 | Jason, Bedivere, Altria Caster, Oberon | clears (min 100.5%) |  |  |
| 11811 | 94073811/1 | Altria Caster, Katsushika Hokusai (Saber), Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 113.1%) |  |  |
| 25969 | 94069712/1 | Altria Caster, Chen Gong, Circe, Oberon | clears (min 102.9%) |  |  |
| 27137 | 94069712/1 | Morgan, Xuanzang Sanzang, Oberon | clears (min 106.3%) |  |  |
| 38681 | 94074711/1 | Altria Caster, Iyo, Martha (Santa), Oberon | clears (min 109.2%) |  |  |
| 31195 | 94082614/1 | Charlemagne, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | wave 2: f0 NP gauge below 100% |  |  |
| 20894 | 94087109/1 | Okita Souji Alter (Saber), Scáthach-Skadi (Ruler), Nero Claudius (Bride) | clears (min 143.7%) |  |  |
| 38484 | 94087109/1 | Senji Muramasa, Altria Caster, Tamamo-no-Mae, Altria Caster | clears (min 108.4%) |  |  |
| 14487 | 94088111/1 | Aesc the Rain Witch, Altria Caster, Lady Avalon, Altria Caster | clears (min 100.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 27738 | 94088111/1 | Aesc the Rain Witch, Altria Caster, Gilgamesh, Altria Caster | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 22262 | 94090305/1 | Astraea, Bartholomew Roberts, Sakata Kintoki, Oberon, Mysterious Ranmaru X, Saika Magoichi | wave 1: wave not cleared, 100.0% HP left |  |  |
| 22425 | 94090209/1 | Altria Caster, Tezcatlipoca, Altria Caster, Gilgamesh | clears (min 107.0%) |  |  |
| 28056 | 94090208/1 | Taigong Wang, Sakata Kintoki (Rider), Habetrot, Scáthach-Skadi (Ruler) | clears (min 105.2%) |  |  |
| 26441 | 94091610/1 | Altria Caster, Antonio Salieri, Nemo | clears (min 103.2%) |  |  |
| 33571 | 94095710/1 | Mélusine, Koyanskaya of Dark, Oberon | wave 1: wave not cleared, 29.3% HP left |  |  |
| 33996 | 94095710/1 | Edmond Dantès, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Scáthach-Skadi | clears (min 107.8%) |  |  |
| 63002 | 94095710/1 | Tezcatlipoca, Monte Cristo, Tezcatlipoca | clears (min 121.0%) |  |  |
| 32392 | 94095809/1 | Altria Caster, Senji Muramasa, Aozaki Aoko | clears (min 100.8%) |  |  |
| 32637 | 94095809/1 | Scáthach-Skadi (Ruler), Okita Souji Alter (Saber), Scáthach-Skadi | clears (min 103.4%) |  |  |
| 33034 | 94095824/1 | Thrúd, Mary Anning, Altria Caster | clears (min 120.1%) |  |  |
| 35560 | 94096911/1 | Oda Nobunaga (Berserker), Arash, Oberon, Koyanskaya of Dark, Cnoc na Riabh Yaraändoo | clears (min 101.8%) |  |  |
| 36513 | 94096910/1 | Nero Claudius (Bride), Oberon, Archetype: EARTH | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 39129 | 94096910/1 | Scáthach-Skadi, Okita Souji Alter (Saber), Scáthach-Skadi (Ruler) | clears (min 228.7%) |  |  |
| 39130 | 94096910/1 | Scáthach-Skadi (Ruler), Okita Souji Alter (Saber), Scáthach-Skadi (Ruler), Oberon | clears (min 204.9%) |  |  |
| 66362 | 94096910/1 | Ibuki-Douji (Berserker), Sizuki Soujyuro, Altria Caster, Jeanne d'Arc | clears (min 101.1%) |  |  |
| 37284 | 94097715/1 | Sakata Kintoki, Queen Medb, Tezcatlipoca | clears (min 102.8%) |  |  |
| 37919 | 94097714/1 | Senji Muramasa, Altria Caster, Nero Claudius (Bride) | clears (min 103.7%) |  |  |
| 57571 | 94097714/1 | Nemo, Tenochtitlan, Cnoc na Riabh Yaraändoo, Oberon | clears (min 110.2%) |  | Tenochtitlan s2: cond:defDown |
| 67746 | 94097714/1 | Altria Pendragon (Alter), Koyanskaya of Light, Oberon | clears (min 174.1%) |  |  |
| 68389 | 94097714/1 | Okita Souji Alter (Saber), Sodom's Beast/Draco, Scáthach-Skadi (Ruler), Oberon, Chloe von Einzbern | clears (min 108.3%) |  |  |
| 38434 | 94098809/1 | Taigong Wang, Sakata Kintoki (Rider), Oberon | clears (min 105.5%) |  |  |
| 63157 | 94098809/1 | Koyanskaya of Dark, Koyanskaya of Dark, Sakata Kintoki | clears (min 100.1%) |  |  |
| 51454 | 94136713/1 | Ereshkigal, Van Gogh (Miner), Altria Caster, Koyanskaya of Light | wave 2: wave not cleared, 5.2% HP left |  | Ereshkigal np: cond:deathUp |
| 66677 | 94143912/1 | Edmond Dantès, Scáthach-Skadi (Ruler), Oberon, Zhuge Liang (Lord El-Melloi II) | clears (min 100.5%) |  |  |
| 91535 | 94143912/1 | Kuonji Alice, Scáthach-Skadi (Ruler), Oberon | clears (min 178.8%) |  |  |
| 25963 | 94088705/1 | James Moriarty, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 25247 | 94088725/1 | Ashiya Douman, Cú Chulainn (Prototype), Scáthach-Skadi (Ruler) | clears (min 100.0%) |  |  |
| 26980 | 94088725/1 | Ashiya Douman, Tezcatlipoca, Ereshkigal, Oberon | clears (min 100.0%) |  |  |
| 44633 | 94088725/1 | Ashiya Douman, Ashiya Douman, Jeanne d'Arc Alter (Berserker), Oberon | clears (min 100.0%) |  |  |
| 44309 | 94088720/1 | Altria Caster, Altria Caster, Nitocris, Altria Caster | clears (min 100.0%) |  |  |
| 44386 | 94088720/1 | Utsumi Erice (Avenger), Altria Pendragon, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 60201 | 94088715/1 | Nemo, Habetrot, Cnoc na Riabh Yaraändoo, Oberon | clears (min 102.1%) |  |  |
| 42678 | 94100105/1 | Ashiya Douman, Nitocris, Mélusine | clears (min 100.0%) |  |  |
| 30790 | 94088730/1 | Aesc the Rain Witch, Altria Caster, Oberon | wave 3: wave not cleared, 7.2% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 46052 | 94100110/1 | Altria Caster, Ishtar, Sima Yi (Reines), Oberon | clears (min 100.9%) |  | Ishtar s2: rate:mark |
| 39932 | 94100125/1 | Sieg, Ryougi Shiki (Assassin), Altria Caster, Altria Caster | clears (min 100.0%) |  |  |
| 39967 | 94100125/1 | Ryougi Shiki (Assassin), Voyager, Scáthach-Skadi (Ruler), Oberon | clears (min 100.0%) |  |  |
| 40036 | 94100130/1 | Altria Caster, Mélusine, Lady Avalon, Oberon | clears (min 100.8%) |  |  |
| 40047 | 94100130/1 | Tezcatlipoca, Queen Medb, Oberon | clears (min 100.4%) |  |  |
| 39461 | 94100115/1 | Altria Caster, Yamato Takeru, Miyamoto Iori, Oberon | clears (min 101.4%) |  |  |
| 70240 | 94100115/1 | Scáthach-Skadi (Ruler), Charlemagne, Bedivere, Oberon | clears (min 102.2%) |  |  |
| 47784 | 93000106/3 | Paracelsus von Hohenheim, Cú Chulainn, Avicebron | clears (min 101.2%) |  |  |
| 25383 | 93000306/3 | Arash, Spartacus, Paul Bunyan, Oberon | clears (min 110.5%) |  |  |
| 33599 | 93000306/3 | Altria Caster, Thrúd, Xu Fu | clears (min 295.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 25473 | 93000301/3 | Arash, Spartacus, Zhuge Liang (Lord El-Melloi II), Cú Chulainn | clears (min 119.5%) |  |  |
| 40693 | 93000301/3 | Cú Chulainn, William Shakespeare, Mélusine | clears (min 104.0%) |  |  |
| 53814 | 93000301/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 529.8%) |  |  |
| 32441 | 93000408/3 | Altria Caster, Ibuki-Douji (Berserker), Paracelsus von Hohenheim | clears (min 117.8%) |  |  |
| 47974 | 93000405/3 | Cú Chulainn, Queen Medb, Oberon | clears (min 100.3%) |  |  |
| 36841 | 93000512/3 | Zhuge Liang (Lord El-Melloi II), Voyager, Oberon | clears (min 113.0%) |  |  |
| 36887 | 93000512/3 | Avicebron, Habetrot, Oberon | clears (min 116.4%) |  |  |
| 37082 | 93000512/3 | Avicebron, Archetype: EARTH, Oberon | clears (min 106.2%) |  | Archetype: EARTH np: held:gainNp |
| 47869 | 93000512/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 53801 | 93000512/3 | Katsushika Hokusai, Xu Fu, Altria Caster | clears (min 114.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 55551 | 93000512/3 | Ereshkigal, Tezcatlipoca, Altria Pendragon (Alter) | clears (min 110.0%) |  | Ereshkigal np: cond:deathUp |
| 23427 | 93000509/3 | Bedivere, Oberon, Archetype: EARTH | clears (min 136.4%) |  | Archetype: EARTH np: held:gainNp |
| 47858 | 93000509/3 | Bedivere, Abigail Williams, Archetype: EARTH | wave 2: wave not cleared, 34.0% HP left |  | Archetype: EARTH np: held:gainNp |
| 25758 | 93000601/3 | Habetrot, Hephaistíon, Oberon | clears (min 120.9%) |  |  |
| 27348 | 93000601/3 | Tezcatlipoca, Gilgamesh, Ozymandias | clears (min 115.8%) |  | Ozymandias s2: rate:atkUp |
| 24922 | 93000610/3 | Oberon, Cú Chulainn, Taigong Wang | clears (min 111.1%) |  |  |
| 24291 | 93000409/3 | Aesc the Rain Witch, Habetrot, Altria Caster | wave 2: no servant in slot 1 |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24745 | 93000409/3 | Paracelsus von Hohenheim, Habetrot, Altria Caster | clears (min 104.1%) |  |  |
| 24753 | 93000603/3 | Nitocris, Ashiya Douman, Archetype: EARTH | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 30974 | 93000603/3 | Ashiya Douman, Nitocris, Cú Chulainn | clears (min 100.0%) |  |  |
| 47985 | 93000507/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.2%) |  |  |
| 101806 | 93000507/3 | Habetrot, Hephaistíon, Oberon | clears (min 121.6%) |  |  |
| 47246 | 93000513/3 | Aesc the Rain Witch, Koyanskaya of Dark, David | clears (min 103.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47414 | 93000502/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47888 | 93000605/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 101.7%) |  |  |
| 25482 | 93000612/3 | Billy the Kid, Oberon, Oberon | clears (min 101.4%) |  |  |
| 27022 | 93000612/3 | Tezcatlipoca, Tezcatlipoca, David | clears (min 126.5%) |  |  |
| 32149 | 93000612/3 | Tezcatlipoca, David, Tezcatlipoca | clears (min 111.5%) |  |  |
| 48015 | 93000612/3 | Oberon, Gilgamesh, Billy the Kid | clears (min 101.1%) |  |  |
| 19608 | 93000609/3 | Arash, Oberon, Ozymandias | clears (min 156.3%) |  | Ozymandias s2: rate:atkUp |
| 26778 | 93000613/3 | Ptolemaîos, Altria Caster, Altria Caster | clears (min 111.6%) |  |  |
| 35708 | 93000614/3 | Tezcatlipoca, Jeanne d'Arc Alter Santa Lily, Tezcatlipoca | clears (min 100.9%) |  |  |
| 35714 | 93000614/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 120.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 57223 | 93000713/3 | Jaguar Warrior, Koyanskaya of Dark, Aesc the Rain Witch | clears (min 104.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 57420 | 93000713/3 | Sakata Kintoki (Rider), Taigong Wang, Taigong Wang | clears (min 116.8%) |  |  |
| 57838 | 93000713/3 | Tezcatlipoca, Tezcatlipoca, Sétanta | clears (min 113.3%) |  |  |
| 32362 | 93000707/3 | Tezcatlipoca, Tezcatlipoca, Gray | clears (min 107.9%) |  |  |
| 46336 | 93000707/3 | Thrúd, Altria Caster, Xu Fu | clears (min 100.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 28868 | 93000709/3 | Ibuki-Douji, Archetype: EARTH, Koyanskaya of Light, Jaguar Warrior, Chloe von Einzbern, Asterios | clears (min 100.9%) |  |  |
| 32371 | 93000709/3 | Cú Chulainn, Ashiya Douman, Nitocris | clears (min 100.0%) |  |  |
| 30933 | 93000708/3 | Oberon, Tezcatlipoca, Arash | clears (min 100.8%) |  |  |
| 47940 | 93000708/3 | Ibuki-Douji (Berserker), Altria Caster, Gilgamesh | clears (min 101.3%) |  |  |
| 39097 | 93000712/3 | Oberon, Cú Chulainn, Sakata Kintoki | clears (min 100.6%) |  |  |
| 49100 | 93000714/3 | Cnoc na Riabh Yaraändoo, Ibuki-Douji (Berserker), Oberon | clears (min 103.4%) |  |  |
| 57839 | 93000714/3 | Altria Caster, Hildr, Nero Claudius (Bride) | clears (min 101.7%) |  |  |
| 40210 | 93000702/3 | Izumo-no-Okuni, Larva/Tiamat, Oberon | clears (min 107.4%) |  |  |
| 22002 | 93020109/3 | Habetrot, Elisabeth Báthory (Cinderella), Oberon, Zhuge Liang (Lord El-Melloi II) | clears (min 104.8%) |  |  |
| 57662 | 93020109/3 | Nemo (Santa), Jeanne d'Arc Alter (Berserker), Oberon, Zhuge Liang (Lord El-Melloi II) | clears (min 112.6%) |  | Nemo (Santa) s1: held:atkUp |
| 32414 | 93020204/3 | Aesc the Rain Witch, Koyanskaya of Dark, Miyamoto Iori | clears (min 118.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32415 | 93020204/3 | Aesc the Rain Witch, Altria Caster, Oberon | clears (min 108.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32427 | 93020204/3 | Oberon, Mélusine, Sizuki Soujyuro | clears (min 133.2%) |  |  |
| 30119 | 93020110/3 | Ptolemaîos, Jeanne d'Arc (Alter), Oberon | clears (min 102.7%) |  |  |
| 32426 | 93020110/3 | Oberon, Habetrot, Sizuki Soujyuro | clears (min 115.3%) |  |  |
| 31419 | 93020103/3 | Oberon, Morgan, Koyanskaya of Dark | clears (min 104.0%) |  |  |
| 37034 | 93020103/3 | Paracelsus von Hohenheim, Percival, Altria Caster | clears (min 100.2%) |  |  |
| 46996 | 93020103/3 | Oberon, Aesc the Rain Witch, Cú Chulainn | wave 2: wave not cleared, 19.8% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48063 | 93020103/3 | Cú Chulainn, Koyanskaya of Light, Leonardo da Vinci (Ruler) | clears (min 100.2%) |  |  |
| 50070 | 93020103/3 | Tezcatlipoca, Oberon, Spartacus | clears (min 100.1%) |  |  |
| 45686 | 93020206/3 | Aesc the Rain Witch, Thomas Edison, Charlotte Corday (Caster) | clears (min 112.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48089 | 93020206/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.6%) |  |  |
| 48092 | 93020207/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21974 | 93020402/3 | Oberon, Archetype: EARTH, Ozymandias | clears (min 109.0%) |  | Ozymandias s2: rate:atkUp; Archetype: EARTH np: held:gainNp |
| 46582 | 93020402/3 | Aesc the Rain Witch, Koyanskaya of Dark, Lu Bu Fengxian | clears (min 100.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48181 | 93020402/3 | Archetype: EARTH, Elisabeth Báthory (Cinderella), Oberon | clears (min 102.4%) |  | Archetype: EARTH np: held:gainNp |
| 59664 | 93020402/3 | Archetype: EARTH, Sakamoto Ryouma, Oberon | clears (min 106.6%) |  | Archetype: EARTH np: held:gainNp |
| 61019 | 93020402/3 | Aesc the Rain Witch, Thomas Edison, Sakamoto Ryouma | clears (min 112.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21958 | 93020401/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 118.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 40269 | 93020401/3 | Mélusine, Archetype: EARTH, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 48124 | 93020401/3 | Avicebron, Habetrot, Nitocris | clears (min 100.0%) |  |  |
| 21961 | 93020403/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 103.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 27973 | 93020403/3 | Taigong Wang, Taigong Wang, Voyager | clears (min 107.1%) |  | Voyager np: held:gainNp |
| 30181 | 93020403/3 | Aesc the Rain Witch, Suzuka Gozen (Vacay), Koyanskaya of Dark | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 46614 | 93020408/3 | Murasaki Shikibu, Altria Caster, Xu Fu | clears (min 101.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 20250 | 93020307/3 | Aesc the Rain Witch, Altria Pendragon Alter (Rider), Koyanskaya of Dark | wave 1: f2 skill 3 is on cooldown |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48118 | 93020307/3 | Archetype: EARTH, Oberon, Asagami Fujino | clears (min 102.4%) |  |  |
| 48120 | 93020307/3 | Iyo, Abigail Williams, Archetype: EARTH | wave 2: wave not cleared, 34.1% HP left |  | Archetype: EARTH np: held:gainNp |
| 21949 | 93020305/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 112.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 21963 | 93020404/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 102.2%) |  | Archetype: EARTH np: held:gainNp |
| 22708 | 93020405/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 108.8%) |  |  |
| 32473 | 93020304/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 102.1%) |  | Archetype: EARTH np: held:gainNp |
| 34044 | 93020308/3 | Tezcatlipoca, Tezcatlipoca, Bedivere | clears (min 100.3%) |  |  |
| 36770 | 93020308/3 | Charlotte Corday (Caster), Zhuge Liang (Lord El-Melloi II), Archetype: EARTH | clears (min 100.4%) |  |  |
| 47281 | 93020308/3 | Aesc the Rain Witch, Koyanskaya of Dark, Oda Nobunaga | clears (min 100.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 28818 | 93030202/3 | Taigong Wang, Ryougi Shiki (Saber), Archetype: EARTH | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 32345 | 93030202/3 | Aesc the Rain Witch, Koyanskaya of Dark, Ishtar | clears (min 108.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 33658 | 93030202/3 | Archetype: EARTH, Leonardo da Vinci, Nitocris | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 48154 | 93030202/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 32480 | 93030303/3 | Oberon, Cú Chulainn, Larva/Tiamat | clears (min 151.9%) |  |  |
| 48210 | 93030303/3 | Cú Chulainn, Koyanskaya of Light, Leonardo da Vinci (Ruler) | clears (min 100.2%) |  |  |
| 38760 | 93030311/3 | Archetype: EARTH, Ishtar, Oberon | clears (min 104.7%) |  | Ishtar s2: rate:mark |
| 47094 | 93030311/3 | Habetrot, Kukulcan, Oberon | clears (min 101.2%) |  |  |
| 21856 | 93030405/3 | Oberon, Archetype: EARTH, Mélusine | clears (min 113.8%) |  | Archetype: EARTH np: held:gainNp |
| 32486 | 93030306/3 | Hildr, Tezcatlipoca, Altria Caster | clears (min 110.6%) |  |  |
| 30008 | 93030503/3 | Tezcatlipoca, William Shakespeare, Tezcatlipoca | clears (min 104.9%) |  |  |
| 37963 | 93030509/3 | Hephaistíon, Habetrot, Oberon, Romulus | clears (min 101.6%) |  |  |
| 31755 | 93030510/3 | Mordred (Rider), Mary Anning, Altria Caster | clears (min 137.2%) |  |  |
| 21888 | 93030506/3 | Archetype: EARTH, Taigong Wang, Nero Claudius (Bride) | clears (min 102.0%) |  | Archetype: EARTH np: held:gainNp |
| 25143 | 93030506/3 | Leonardo da Vinci, Nero Claudius (Bride), Altria Caster | clears (min 116.2%) |  |  |
| 32501 | 93030506/3 | Tezcatlipoca, Taigong Wang, Miyamoto Iori | clears (min 126.0%) |  |  |
| 32504 | 93030506/3 | Tezcatlipoca, Tezcatlipoca, Arthur Pendragon (Prototype) | clears (min 123.7%) |  |  |
| 34613 | 93030506/3 | Siegfried, Helena Blavatsky, Tezcatlipoca | clears (min 108.8%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 31232 | 93030411/3 | Koyanskaya of Light, Cú Chulainn, William Shakespeare | clears (min 106.0%) |  |  |
| 32491 | 93030411/3 | Oberon, Cú Chulainn, Morgan | clears (min 118.4%) |  |  |
| 32493 | 93030507/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 110.2%) |  |  |
| 43105 | 93030507/3 | Tawara Touta, Tezcatlipoca, Tezcatlipoca | clears (min 114.5%) |  |  |
| 48291 | 93030507/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87503 | 93030507/3 | Lord Logres, Oberon | clears (min 116.3%) |  |  |
| 88131 | 93030507/3 | William Shakespeare, Solomon, Oberon | clears (min 101.6%) |  |  |
| 44357 | 93030505/3 | Tezcatlipoca, Altria Caster, Paracelsus von Hohenheim | clears (min 111.5%) |  |  |
| 48594 | 93030505/3 | Oberon, Tezcatlipoca, Spartacus | clears (min 102.7%) |  |  |
| 46793 | 93030501/3 | Senji Muramasa, Oberon, Voyager | clears (min 101.4%) |  |  |
| 22013 | 93030601/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 136.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32128 | 93030601/3 | Tezcatlipoca, Tawara Touta, Locusta | clears (min 100.4%) |  |  |
| 48316 | 93030603/3 | Cú Chulainn, Avicebron, Oberon | clears (min 101.6%) |  |  |
| 22024 | 93030608/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 114.1%) |  | Archetype: EARTH np: held:gainNp |
| 31879 | 93030608/3 | Tezcatlipoca, Romulus, Tezcatlipoca | clears (min 141.5%) |  |  |
| 32518 | 93030608/3 | Oberon, Cú Chulainn, Tezcatlipoca | clears (min 108.2%) |  |  |
| 67538 | 93030608/3 | Ibuki-Douji (Berserker), Gilgamesh, Altria Caster | clears (min 124.1%) |  |  |
| 71763 | 93030608/3 | Ereshkigal, Gilgamesh, Tezcatlipoca | clears (min 119.1%) |  | Ereshkigal np: cond:deathUp |
| 25170 | 93030604/3 | Xu Fu, Habetrot, Altria Caster | clears (min 127.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 22034 | 93030707/3 | Oberon, Archetype: EARTH, Morgan | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 48349 | 93030707/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.1%) |  |  |
| 22028 | 93030702/3 | Oberon, Hephaistíon, Morgan | clears (min 113.9%) |  |  |
| 28616 | 93030704/3 | Tezcatlipoca, Arjuna (Alter), Tezcatlipoca | clears (min 100.2%) |  |  |
| 48340 | 93030704/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 102.7%) |  |  |
| 31573 | 93030708/3 | Tezcatlipoca, Tezcatlipoca, Zhang Jue | clears (min 123.7%) |  |  |
| 50228 | 93030708/3 | Kazuradrop, Kazuradrop, Suzuka Gozen (Vacay) | clears (min 101.7%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 47730 | 93030710/3 | Cú Chulainn, Larva/Tiamat, Oberon | clears (min 100.0%) |  |  |
| 48772 | 93030705/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 15.7% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 22049 | 93030808/3 | Tezcatlipoca, Tezcatlipoca, Siegfried | clears (min 101.3%) |  |  |
| 48305 | 93030808/3 | Archetype: EARTH, Altria Pendragon, Oberon | clears (min 100.3%) |  | Archetype: EARTH np: held:gainNp |
| 14261 | 93031000/3 | Habetrot, Archetype: EARTH, Ashiya Douman | clears (min 107.2%) |  | Archetype: EARTH np: held:gainNp |
| 36680 | 93031000/3 | Nitocris (Alter), Ashiya Douman, Ashiya Douman | clears (min 106.5%) |  |  |
| 37742 | 93031000/3 | Arjuna (Alter), Voyager, Tezcatlipoca | clears (min 109.1%) |  |  |
| 39723 | 93031000/3 | Koyanskaya of Dark, Aesc the Rain Witch, Sessyoin Kiara (Moon Cancer) | clears (min 120.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp |
| 63567 | 93031000/3 | Archetype: EARTH, Oberon, Taigong Wang | clears (min 127.1%) |  | Archetype: EARTH np: held:gainNp |
| 32521 | 93030711/3 | Aesc the Rain Witch, Sen-no-Rikyu, Gilgamesh | clears (min 112.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32523 | 93030711/3 | Tezcatlipoca, Helena Blavatsky, Gilgamesh | clears (min 100.1%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 37639 | 93030711/3 | Altria Caster, Sieg, Xu Fu | clears (min 140.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48352 | 93030711/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48148 | 93030813/3 | Archetype: EARTH, Spartacus, Oberon | clears (min 109.4%) |  | Archetype: EARTH np: held:gainNp |
| 48383 | 93030813/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 64069 | 93030813/3 | Arjuna (Alter), Oberon, Tezcatlipoca | clears (min 101.4%) |  |  |
| 22053 | 93030811/3 | Oberon, Archetype: EARTH, Altria Pendragon | clears (min 119.7%) |  | Archetype: EARTH np: held:gainNp |
| 47112 | 93030811/3 | Yamato Takeru, Altria Caster, Paracelsus von Hohenheim | clears (min 100.4%) |  |  |
| 64068 | 93030811/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 101.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 11194 | 93030812/3 | Taigong Wang, Kama, Oberon | clears (min 116.6%) |  |  |
| 48697 | 93030805/3 | Suzuka Gozen (Vacay), Archetype: EARTH, Taigong Wang | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 33345 | 93031014/3 | Aesc the Rain Witch, Koyanskaya of Dark, UDK-Barghest | clears (min 114.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 41025 | 93031007/3 | UDK-Barghest, Mélusine, Oberon, Chloe von Einzbern, Jaguar Warrior, Paul Bunyan | clears (min 101.5%) |  | Mélusine s2: cond:gainStar |
| 48700 | 93031007/3 | Suzuka Gozen (Vacay), Archetype: EARTH, Taigong Wang | clears (min 100.4%) |  | Archetype: EARTH np: held:gainNp |
| 22062 | 93031003/3 | Oberon, Archetype: EARTH, Kriemhild | clears (min 102.7%) |  | Archetype: EARTH np: held:gainNp |
| 47133 | 93031003/3 | Ryougi Shiki (Assassin), Archetype: EARTH, Ashiya Douman | clears (min 100.0%) |  |  |
| 47168 | 93031008/3 | Avicebron, Archetype: EARTH, Ashiya Douman | wave 3: wave not cleared, 7.6% HP left |  | Archetype: EARTH np: held:gainNp |
| 88170 | 93031008/3 | William Shakespeare, Solomon, Oberon | clears (min 100.1%) |  |  |
| 47180 | 93031009/3 | Avicebron, Archetype: EARTH, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 48412 | 93031009/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 22063 | 93031004/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 127.7%) |  | Archetype: EARTH np: held:gainNp |
| 48396 | 93031004/3 | Ptolemaîos, Altria Caster, Paracelsus von Hohenheim | clears (min 100.9%) |  |  |
| 23472 | 93031015/3 | Jeanne d'Arc (Archer), Habetrot, Altria Caster | clears (min 101.8%) |  |  |
| 47256 | 93031015/3 | Habetrot, Altria Caster, Xu Fu | clears (min 101.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 22100 | 93031301/3 | Oberon, Mélusine, Ereshkigal | clears (min 136.3%) |  |  |
| 87708 | 93031210/3 | Lord Logres, Oberon, Spartacus | clears (min 101.2%) |  |  |
| 30742 | 93031207/3 | Habetrot, Morgan, Oberon | clears (min 118.8%) |  |  |
| 22098 | 93031216/3 | Tezcatlipoca, Tezcatlipoca, Altria Pendragon | clears (min 106.4%) |  |  |
| 50295 | 93031216/3 | Kazuradrop, Kazuradrop, Geronimo | clears (min 100.5%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 22088 | 93031208/3 | Oberon, Archetype: EARTH, Charlotte Corday (Caster) | clears (min 102.5%) |  | Archetype: EARTH np: held:gainNp |
| 48444 | 93031201/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 22081 | 93031211/3 | Tezcatlipoca, Tezcatlipoca, Gray | clears (min 102.3%) |  |  |
| 22095 | 93031209/3 | Oberon, Archetype: EARTH, Morgan | clears (min 110.1%) |  | Archetype: EARTH np: held:gainNp |
| 22113 | 93031212/3 | Oberon, Aesc the Rain Witch, Sen-no-Rikyu | clears (min 105.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32484 | 93031212/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 105.2%) |  |  |
| 21660 | 93031307/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 105.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 26860 | 93031307/3 | Archetype: EARTH, Ereshkigal, Ishtar | clears (min 101.0%) |  | Ishtar s2: rate:mark |
| 29150 | 93031307/3 | Xu Fu, Nitocris (Alter), Altria Caster | clears (min 129.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 14245 | 93031315/3 | Helena Blavatsky, Gilgamesh, Taigong Wang | clears (min 101.1%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 25575 | 93031316/3 | Helena Blavatsky, Tezcatlipoca, Oberon | clears (min 125.1%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 26759 | 93031316/3 | Mélusine, Koyanskaya of Dark, Oberon | clears (min 101.1%) |  |  |
| 48498 | 93031316/3 | Tezcatlipoca, Oberon, Gilgamesh | clears (min 108.1%) |  |  |
| 26820 | 93031311/3 | Gilgamesh, Hephaistíon, Oberon | clears (min 106.5%) |  |  |
| 21696 | 93031312/3 | Tezcatlipoca, Tezcatlipoca, Arthur Pendragon (Prototype) | clears (min 120.9%) |  |  |
| 47695 | 93031312/3 | Habetrot, Altria Caster, Xu Fu | clears (min 107.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 76467 | 93031312/3 | Mélusine, Sima Yi (Reines), Koyanskaya of Light | clears (min 140.8%) |  |  |
| 20924 | 93031306/3 | Merlin, Cú Chulainn, Koyanskaya of Light | clears (min 111.5%) |  |  |
| 37581 | 93031306/3 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 101.3%) |  |  |
| 48477 | 93031306/3 | Avicebron, Habetrot, Ashiya Douman | clears (min 100.0%) |  |  |
| 34031 | 93031303/3 | Oberon, Archetype: EARTH, Siegfried | clears (min 126.9%) |  | Archetype: EARTH np: held:gainNp |
| 48473 | 93031303/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 108.3%) |  |  |
| 21694 | 93031314/3 | Tezcatlipoca, Tezcatlipoca, Ivan the Terrible | clears (min 104.5%) |  |  |
| 48710 | 93031314/3 | Ishtar (Rider), Archetype: EARTH, Taigong Wang | clears (min 100.7%) |  |  |
| 21657 | 93031308/3 | Altria Caster, Jeanne d'Arc (Archer), Xu Fu | clears (min 101.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 21699 | 93031308/3 | Tezcatlipoca, Tezcatlipoca, Florence Nightingale (Santa) | clears (min 112.8%) |  |  |
| 21664 | 93031304/3 | Gilgamesh, Hephaistíon, Altria Caster | clears (min 117.3%) |  |  |
| 61757 | 93031304/3 | Oberon, Phantasmoon, Billy the Kid | clears (min 100.4%) |  | Phantasmoon np: held:gainNp |
| 47713 | 93031313/3 | Gilgamesh, Altria Caster, Xu Fu | clears (min 107.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48505 | 93031313/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.3%) |  |  |
| 23378 | 94090701/1 | Sodom's Beast/Draco, Cnoc na Riabh Yaraändoo, Habetrot, Gilgamesh, Oberon, Mary Anning | clears (min 100.4%) |  |  |
| 39556 | 94100501/1 | Katsushika Hokusai (Saber), Ibuki-Douji (Berserker), Altria Caster, Oberon, Miss Crane | clears (min 100.9%) |  | Miss Crane s1: cond:gainStar |
| 33609 | 94093201/1 | Ashiya Douman, "First Hassan", Euryale, Oberon | wave 2: wave not cleared, 11.4% HP left |  | "First Hassan" s1: cond:cardUp |
| 70817 | 94093201/1 | Altria Caster, Morgan, Altria Caster, Oberon | clears (min 100.1%) |  |  |
| 12430 | 93040105/1 | Ashiya Douman, Sakata Kintoki, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 12550 | 93040105/1 | Charles-Henri Sanson, Ashiya Douman, Oberon, Oberon | clears (min 100.0%) |  |  |
| 13905 | 93040105/1 | Jeanne d'Arc Alter (Berserker), Zhuge Liang (Lord El-Melloi II), Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 31074 | 94095302/1 | Sodom's Beast/Draco, Lady Avalon, Oberon | clears (min 109.5%) |  |  |
| 31228 | 94095302/1 | Sodom's Beast/Draco, Gilgamesh, Oberon | clears (min 104.7%) |  |  |
| 31105 | 94095302/1 | Oberon, Carmilla, Koyanskaya of Dark, Cnoc na Riabh Yaraändoo | clears (min 116.6%) |  |  |
| 38855 | 94100502/1 | Altria Caster, Sima Yi (Reines), Sodom's Beast/Draco, Oberon | clears (min 110.8%) |  |  |
| 21742 | 94086601/1 | Koyanskaya of Light, Altria Pendragon (Alter), Oberon | clears (min 113.0%) |  |  |
| 37671 | 94086601/1 | Mysterious Heroine X (Alter), Tezcatlipoca, Altria Caster, Zhuge Liang (Lord El-Melloi II) | clears (min 101.2%) |  |  |
| 37787 | 94086601/1 | Kukulcan, Sodom's Beast/Draco, Cnoc na Riabh Yaraändoo, Oberon, Don Quixote, Paul Bunyan | clears (min 101.0%) |  |  |
| 45227 | 94086601/1 | Tezcatlipoca, Bedivere, Altria Caster, Oberon | clears (min 125.3%) |  |  |
| 28558 | 93040102/1 | Altria Caster, Altria Caster, Lady Avalon | clears (min 100.9%) |  |  |
| 31426 | 93040102/1 | Tamamo-no-Mae, Altria Caster, Sodom's Beast/Draco, Cnoc na Riabh Yaraändoo | clears (min 100.8%) |  |  |
| 30077 | 93040302/3 | Cú Chulainn, Gilgamesh, Oberon | clears (min 110.4%) |  |  |
| 30598 | 93040302/3 | Tezcatlipoca, Tawara Touta, Tezcatlipoca | clears (min 117.5%) |  |  |
| 50317 | 93040302/3 | Kazuradrop, Kazuradrop, Geronimo | clears (min 100.2%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 64284 | 93040302/3 | Ptolemaîos, Nitocris (Alter), Ptolemaîos | clears (min 111.9%) |  |  |
| 19612 | 93040203/3 | Mélusine, Mary Anning, Altria Caster | clears (min 173.5%) |  |  |
| 37794 | 93040203/3 | Xu Fu, Altria Caster, Tezcatlipoca | clears (min 101.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 45291 | 93040203/3 | Mélusine, Chloe von Einzbern, Altria Caster | clears (min 144.8%) |  |  |
| 20757 | 93040210/3 | Taigong Wang, Jacques de Molay, Archetype: EARTH | clears (min 115.5%) |  | Archetype: EARTH np: held:gainNp |
| 21408 | 93040210/3 | Taigong Wang, Helena Blavatsky, Cnoc na Riabh Yaraändoo | clears (min 109.8%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 11172 | 93040201/3 | Paracelsus von Hohenheim, Percival, Altria Caster | clears (min 131.0%) |  |  |
| 13065 | 93040201/3 | Aesc the Rain Witch, Ibuki-Douji (Berserker), Koyanskaya of Light | wave 3: wave not cleared, 1.1% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 51286 | 93040201/3 | Mélusine, Mary Anning, Altria Caster | clears (min 200.6%) |  |  |
| 31242 | 93040301/3 | Cú Chulainn, Ashiya Douman, Ashiya Douman | clears (min 100.8%) |  |  |
| 32252 | 93040301/3 | Tezcatlipoca, Tezcatlipoca, Gray | clears (min 139.4%) |  |  |
| 48552 | 93040208/3 | Tezcatlipoca, Altria Caster, Xu Fu | clears (min 123.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48557 | 93040209/3 | Tezcatlipoca, Oberon, Spartacus | clears (min 101.8%) |  |  |
| 30622 | 93040304/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 119.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 31244 | 93040304/3 | Archetype: EARTH, Habetrot, Ptolemaîos | clears (min 106.0%) |  | Archetype: EARTH np: held:gainNp |
| 32270 | 93040304/3 | Aesc the Rain Witch, Koyanskaya of Light, Ibuki-Douji (Berserker) | wave 3: wave not cleared, 7.0% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32255 | 93040307/3 | Ashiya Douman, Archetype: EARTH, Ereshkigal | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 32285 | 93040307/3 | Aesc the Rain Witch, Koyanskaya of Dark, Ereshkigal | clears (min 103.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21677 | 93040206/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 123.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32545 | 93040206/3 | Aesc the Rain Witch, Koyanskaya of Dark, Demon King Nobunaga | wave 3: wave not cleared, 37.3% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Demon King Nobunaga s1: cond:atkUp |
| 37812 | 93040206/3 | Oberon, Leonardo da Vinci, Scáthach-Skadi | clears (min 102.0%) |  |  |
| 50311 | 93040206/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 109.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 30373 | 93040309/3 | Archetype: EARTH, Bradamante, Tezcatlipoca | clears (min 101.8%) |  |  |
| 30696 | 93040309/3 | Xu Fu, Percival, Altria Caster | clears (min 105.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32286 | 93040309/3 | Aesc the Rain Witch, Koyanskaya of Dark, Ereshkigal | clears (min 118.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48613 | 93040309/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.3%) |  |  |
| 48615 | 93040309/3 | Oberon, Tezcatlipoca, Jeanne d'Arc Alter Santa Lily | clears (min 100.5%) |  |  |
| 48616 | 93040309/3 | Oberon, Tezcatlipoca, Hektor | clears (min 104.0%) |  |  |
| 25301 | 93040204/3 | Tezcatlipoca, Tezcatlipoca, Dobrynya Nikitich | clears (min 117.8%) |  |  |
| 32277 | 93040204/3 | Aesc the Rain Witch, Koyanskaya of Light, Ibuki-Douji (Berserker) | clears (min 139.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48534 | 93040204/3 | Habetrot, Altria Caster, Xu Fu | clears (min 100.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 30048 | 93040306/3 | Koyanskaya of Dark, Archetype: EARTH, Oberon | clears (min 108.5%) |  | Archetype: EARTH np: held:gainNp |
| 30055 | 93040305/3 | Koyanskaya of Dark, Archetype: EARTH, Oberon | clears (min 155.5%) |  | Archetype: EARTH np: held:gainNp |
| 44106 | 93040305/3 | Aesc the Rain Witch, Thomas Edison, Oberon | clears (min 122.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 66861 | 93040305/3 | Mash Kyrielight, Ishtar (Rider), Archetype: EARTH | wave 3: f0 NP gauge below 100% |  | Mash Kyrielight np: cond:atkUp cond:npDmgUp buff:skillRankUp |
| 31326 | 93040303/3 | Altria Caster, Altria Caster, Archetype: EARTH | clears (min 107.4%) |  | Archetype: EARTH np: held:gainNp |
| 30633 | 93040308/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 100.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37773 | 93040205/3 | Xu Fu, Percival, Altria Caster | clears (min 113.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48539 | 93040205/3 | Habetrot, Altria Caster, Xu Fu | clears (min 110.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48540 | 93040205/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 57520 | 93040211/3 | Paracelsus von Hohenheim, Thrúd, Altria Caster | clears (min 107.5%) |  |  |
| 61301 | 93040211/3 | Thrúd, Paracelsus von Hohenheim, Altria Caster | clears (min 121.0%) |  |  |
| 48629 | 93040311/3 | Habetrot, Altria Caster, Sizuki Soujyuro | clears (min 100.0%) |  |  |
| 49463 | 94006812/1 | Cú Chulainn, Morgan, Oberon | clears (min 100.1%) |  |  |
| 52875 | 94006804/1 | Tezcatlipoca, Gilgamesh, Tezcatlipoca | clears (min 155.2%) |  |  |
| 67568 | 94006804/1 | Helena Blavatsky, Minamoto-no-Tametomo, Oberon | clears (min 108.8%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 49393 | 94006816/1 | Habetrot, Oberon, Paracelsus von Hohenheim | clears (min 101.2%) |  |  |
| 49415 | 94006825/1 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 100.2%) |  |  |
| 14055 | 94061605/1 | Abigail Williams, Morgan, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 179.3%) |  |  |
| 33296 | 94061605/1 | Archetype: EARTH, Penthesilea, Oberon | clears (min 128.9%) |  | Archetype: EARTH np: held:gainNp |
| 38029 | 94061615/1 | Archetype: EARTH, Meltryllis, Oberon | clears (min 113.9%) |  | Archetype: EARTH np: held:gainNp |
| 48871 | 94066101/1 | Percival, Gilgamesh, Altria Caster | clears (min 108.8%) |  |  |
| 74930 | 94066101/1 | Percival, Gilgamesh, Altria Caster | clears (min 110.3%) |  |  |
| 78870 | 94066101/1 | Altria Caster, Mélusine, Ereshkigal | wave 1: f1 NP gauge below 100% |  |  |
| 76957 | 94061635/1 | Xu Fu (Avenger), Aesc the Rain Witch, Taigong Wang | wave 2: wave not cleared, 39.9% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 39623 | 94061635/1 | Aesc the Rain Witch, Morgan, Oberon | wave 3: wave not cleared, 25.7% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 40221 | 94061635/1 | Sodom's Beast/Draco, Morgan, Archetype: EARTH | wave 1: wave not cleared, 2.6% HP left |  | Archetype: EARTH np: held:gainNp |
| 71703 | 94061635/1 | Ereshkigal, Sizuki Soujyuro, Altria Caster | wave 2: f0 NP gauge below 100% |  | Ereshkigal np: cond:deathUp |
| 25542 | 94066102/1 | Altria Caster, Yamato Takeru, Xu Fu | clears (min 104.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 40426 | 94066102/1 | Senji Muramasa, Nero Claudius (Bride), Altria Caster | clears (min 109.9%) |  |  |
| 59831 | 94066102/1 | Altria Caster, Jason, Nero Claudius (Bride) | clears (min 106.6%) |  |  |
| 39341 | 94061630/1 | Murasaki Shikibu (Rider), Taigong Wang, Archetype: EARTH | clears (min 107.4%) |  | Archetype: EARTH np: held:gainNp |
| 26858 | 94061620/1 | Scáthach, Archetype: EARTH, Archetype: EARTH | clears (min 149.0%) |  | Archetype: EARTH np: held:gainNp |
| 31833 | 94066105/1 | Taigong Wang, Archetype: EARTH, Astolfo | clears (min 116.5%) |  | Astolfo s3: cond:regainStar; Archetype: EARTH np: held:gainNp |
| 13149 | 94066107/1 | Altria Caster, Durgā, Altria Caster | clears (min 100.5%) |  |  |
| 49148 | 94066107/1 | Nero Claudius (Bride), Ptolemaîos, Altria Caster | clears (min 108.1%) |  |  |
| 92973 | 94066104/1 | Ereshkigal, Locusta, Tezcatlipoca | clears (min 108.7%) |  | Ereshkigal np: cond:deathUp |
| 25679 | 94066106/1 | Wu Zetian (Caster), Oberon, Archetype: EARTH | wave 3: wave not cleared, 5.2% HP left |  | Archetype: EARTH np: held:gainNp |
| 66799 | 94066106/1 | Aesc the Rain Witch, Oberon, Gilgamesh, Nitocris, Geronimo, Miyu Edelfelt | clears (min 117.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 82104 | 94066106/1 | Louhi, Kuonji Alice, Scáthach-Skadi (Ruler) | clears (min 103.7%) |  |  |
| 23067 | 94066509/1 | Francis Drake, Habetrot, Hephaistíon, Oberon | clears (min 103.1%) |  |  |
| 25203 | 94066509/1 | Altria Caster, Habetrot, Ozymandias, Oberon | clears (min 110.2%) |  | Ozymandias s2: rate:atkUp |
| 22210 | 94066507/1 | Habetrot, Martha (Santa), Nero Claudius (Bride), Altria Caster | clears (min 106.8%) |  |  |
| 12518 | 94067624/1 | Oberon, Arash, Koyanskaya of Light, Oberon | clears (min 102.7%) |  |  |
| 24773 | 94067624/1 | Mélusine, Arash, Oberon, Koyanskaya of Light | clears (min 100.5%) |  |  |
| 20086 | 94067109/1 | Altria Pendragon, Oberon, Oberon | clears (min 101.9%) |  |  |
| 23396 | 94067109/1 | Koyanskaya of Dark, Altria Pendragon, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 24968 | 94067634/1 | Habetrot, Leonardo da Vinci, Altria Caster, Martha (Santa) | clears (min 100.4%) |  |  |
| 12124 | 94067644/1 | Oberon, Arash, Koyanskaya of Light, Oberon | clears (min 101.6%) |  |  |
| 19811 | 94067644/1 | Elisabeth Báthory (Cinderella), Gray, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 111.2%) |  |  |
| 25172 | 94067644/1 | Arash, Mélusine, Oberon, Florence Nightingale (Santa) | clears (min 115.9%) |  |  |
| 19443 | 94076311/1 | Billy the Kid, Elisa the Nine-Tattooed Dragon, Scáthach-Skadi (Ruler), Oberon | clears (min 100.0%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 48942 | 94076311/1 | Anastasia & Viy, Elisa the Nine-Tattooed Dragon, Altria Caster, Oberon | clears (min 108.3%) |  |  |
| 49198 | 94076311/1 | Elisa the Nine-Tattooed Dragon, Chloe von Einzbern, Altria Caster, Oberon | clears (min 108.6%) |  |  |
| 37344 | 94076310/1 | Thrúd, Altria Caster, Xu Fu, Zhuge Liang (Lord El-Melloi II) | clears (min 103.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 25019 | 94072809/1 | Habetrot, Elisabeth Báthory (Cinderella), Oberon, Koyanskaya of Light | clears (min 104.0%) |  |  |
| 28409 | 94072809/1 | Leonardo da Vinci, Bedivere, Altria Caster | clears (min 101.7%) |  |  |
| 28411 | 94072809/1 | Leonardo da Vinci, Hephaistíon, Altria Caster | clears (min 102.5%) |  |  |
| 31663 | 94072809/1 | Queen Medb, Billy the Kid, Taigong Wang, Oberon | clears (min 107.8%) |  |  |
| 20188 | 94077814/1 | Baobhan Sith, Arash, Queen Medb, Oberon, Oberon | wave 3: wave not cleared, 0.4% HP left |  | Baobhan Sith s3: func:gainHpFromTargets |
| 20466 | 94077814/1 | Arash, Kriemhild, Altria Caster, Oberon, Oberon | clears (min 102.9%) |  |  |
| 44536 | 94077814/1 | Ishtar, Arash, Koyanskaya of Dark, Oberon, Oberon | clears (min 102.3%) |  | Ishtar s2: rate:mark |
| 50554 | 94077814/1 | Arash, Chloe von Einzbern, Altria Caster, Oberon, Oberon | clears (min 102.7%) |  |  |
| 11587 | 94077821/1 | Archetype: EARTH, Koyanskaya of Light, Koyanskaya of Light | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 12776 | 94077821/1 | Mash Kyrielight, Chen Gong, Altria Caster, Lady Avalon, Oberon, Altria Caster | clears (min 106.0%) |  |  |
| 20372 | 94077807/1 | Mélusine, Koyanskaya of Dark, Xu Fu, Oberon, Utsumi Erice, Mary Anning | clears (min 105.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 19591 | 94077807/1 | Scáthach, Ibuki-Douji (Berserker), Altria Caster, Altria Caster | clears (min 100.7%) |  |  |
| 50136 | 94077813/1 | Koyanskaya of Dark, Tamamo-no-Mae (Lancer), Habetrot, Oberon | clears (min 104.3%) |  |  |
| 20260 | 94077820/1 | Taigong Wang, Taigong Wang, Jacques de Molay | clears (min 104.7%) |  |  |
| 20262 | 94077820/1 | Taigong Wang, Taigong Wang, Archetype: EARTH | clears (min 104.1%) |  | Archetype: EARTH np: held:gainNp |
| 21376 | 94078610/1 | Archetype: EARTH, David, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 100.7%) |  |  |
| 53838 | 94078610/1 | Altria Caster, Chen Gong, Karna (Santa), Oberon, Lady Avalon | wave 3: f2 NP gauge below 100% |  |  |
| 11823 | 94078609/1 | Jeanne d'Arc Alter Santa Lily, Mélusine, Oberon | wave 2: wave not cleared, 28.8% HP left |  |  |
| 22009 | 94078609/1 | Utsumi Erice, Altria Caster, Yu Mei-ren (Lancer), Altria Caster | clears (min 113.7%) |  |  |
| 23261 | 94078609/1 | Mélusine, Sen-no-Rikyu, Oberon | clears (min 105.1%) |  |  |
| 26179 | 94080110/1 | Sakata Kintoki, Jinako Carigiri, Queen Medb, Oberon | clears (min 104.5%) |  |  |
| 23418 | 94080110/1 | Sakata Kintoki, Jinako Carigiri, Oberon, Oberon | clears (min 102.8%) |  |  |
| 25318 | 94080110/1 | Martha (Ruler), Jinako Carigiri, Archetype: EARTH, Oberon | clears (min 115.3%) |  |  |
| 14534 | 94080109/1 | Sakata Kintoki (Rider), Taigong Wang, Scáthach-Skadi (Ruler), Oberon | clears (min 125.3%) |  |  |
| 26340 | 94080109/1 | Taigong Wang, Habetrot, Ushiwakamaru, Scáthach-Skadi (Ruler), Bedivere, Nero Claudius (Bride) | clears (min 102.8%) |  |  |
| 27597 | 94080109/1 | Mélusine, Altria Caster, Oberon | wave 2: f0 NP gauge below 100% |  |  |
| 11185 | 94083721/1 | Arash, Archetype: EARTH, Merlin, Martha (Santa), Oberon, Mandricardo | clears (min 104.8%) |  | Archetype: EARTH np: held:gainNp |
| 25308 | 94083721/1 | Ibuki-Douji (Berserker), Archetype: EARTH, Martha (Santa), Zhuge Liang (Lord El-Melloi II) | clears (min 102.4%) |  |  |
| 20352 | 94081910/1 | Altria Pendragon (Archer), Altria Caster, Altria Caster, Helena Blavatsky | clears (min 110.0%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 11228 | 94083713/1 | Koyanskaya of Dark, Penthesilea, Koyanskaya of Dark | clears (min 104.3%) |  |  |
| 32169 | 94083720/1 | Oberon, Koyanskaya of Dark, Wu Zetian (Caster) | wave 3: wave not cleared, 14.1% HP left |  |  |
| 33449 | 94083720/1 | Gilgamesh, Chloe von Einzbern, Altria Caster | clears (min 106.2%) |  |  |
| 35000 | 94083720/1 | Cú Chulainn, Xuanzang Sanzang, Oberon | clears (min 101.5%) |  |  |
| 11472 | 94081909/1 | Archetype: EARTH, Sakata Kintoki, Oberon | clears (min 101.2%) |  | Archetype: EARTH np: held:gainNp |
| 28691 | 94081909/1 | Thrúd, Altria Caster, Euryale, Altria Caster | clears (min 100.9%) |  |  |
| 52988 | 94081908/1 | Taisui Xingjun, Tezcatlipoca, Tezcatlipoca | clears (min 110.9%) |  |  |
| 40547 | 94091022/1 | Oberon, Bedivere, Siegfried | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 40657 | 94091022/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 53755 | 94091022/1 | Oberon, Siegfried, Karna (Santa) | not built: quest: unsupported quest: wave 3: transform deck (ブリテン最つよ妖精騎士) |  |  |
| 43579 | 94088911/1 | Altria Caster, Altria Caster, Chloe von Einzbern, Oberon, Altria Caster | clears (min 100.1%) |  |  |
| 45854 | 94088911/1 | Ashiya Douman, Sakata Kintoki, Oberon | clears (min 100.0%) |  |  |
| 23515 | 94088910/1 | Elisabeth Báthory (Cinderella), Taisui Xingjun, Altria Caster, Oberon | clears (min 102.3%) |  |  |
| 24161 | 94091052/1 | Koyanskaya of Dark, Mélusine, Oberon | clears (min 103.7%) |  |  |
| 50575 | 94091052/1 | Queen Medb, Tezcatlipoca, Ptolemaîos | clears (min 102.1%) |  |  |
| 52635 | 94091052/1 | Ptolemaîos, Altria Pendragon, Oberon | clears (min 103.3%) |  |  |
| 28261 | 94092808/1 | Altria Caster, Ishtar, Oberon | clears (min 100.8%) |  | Ishtar s2: rate:mark |
| 60009 | 94092808/1 | Sei Shounagon, Chloe von Einzbern, Chloe von Einzbern, Oberon | clears (min 101.6%) |  |  |
| 55546 | 94091101/1 | Avicebron, Habetrot, Ashiya Douman | clears (min 100.0%) |  |  |
| 84406 | 94091101/1 | Nemo (Santa), Leonardo da Vinci (Ruler), Altria Caster | clears (min 118.2%) |  |  |
| 24411 | 94091062/1 | Aesc the Rain Witch, Altria Caster, Oberon | clears (min 102.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 46822 | 94092807/1 | Voyager, Queen Medb, Oberon | clears (min 102.1%) |  | Voyager np: held:gainNp |
| 60127 | 94092807/1 | Bradamante, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Scáthach-Skadi | clears (min 112.0%) |  |  |
| 60229 | 94092806/1 | Valkyrie, Scáthach-Skadi, Scáthach-Skadi (Ruler) | clears (min 120.8%) |  |  |
| 29400 | 94093409/1 | Bhīma, Sakamoto Ryouma (Lancer), Altria Caster, Oberon | clears (min 103.3%) |  | Bhīma s3: trigger:attackAfterFunction; Bhīma np: func:damageNp:extra |
| 30685 | 94093409/1 | Altria Caster, Amor (Caren), Scáthach-Skadi (Ruler), Oberon | wave 3: f1 NP gauge below 100% |  | Amor (Caren) passive: cond:atkUp; Amor (Caren) s1: func:gainNpFromTargets |
| 62043 | 94093408/1 | Gilgamesh, Aesc the Rain Witch, Thomas Edison | clears (min 100.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 53111 | 94138604/1 | Tenochtitlan, Scáthach-Skadi (Ruler), Louhi | clears (min 108.9%) |  | Tenochtitlan s2: cond:defDown |
| 110698 | 94138608/1 | Arash, Elisabeth Báthory (Halloween), Oberon, Koyanskaya of Light, Koyanskaya of Light | clears (min 104.7%) |  | Elisabeth Báthory (Halloween) s1: func:gainNpIndividualSum |
| 55897 | 94139008/1 | Ptolemaîos, Tutankhamun, Altria Caster | clears (min 105.8%) |  |  |
| 56154 | 94139008/1 | Gilgamesh, Arash, Koyanskaya of Light, Zhuge Liang (Lord El-Melloi II) | clears (min 134.2%) |  |  |
| 56157 | 94139008/1 | Louhi, Scáthach-Skadi (Ruler), Oberon | clears (min 122.1%) |  |  |
| 56168 | 94139008/1 | Ereshkigal, Phantasmoon, Oberon | clears (min 104.9%) |  | Ereshkigal np: cond:deathUp; Phantasmoon np: held:gainNp |
| 53240 | 94138650/1 | Tenochtitlan, Louhi, Archetype: EARTH | clears (min 101.9%) |  | Tenochtitlan s2: cond:defDown; Archetype: EARTH np: held:gainNp |
| 53817 | 94138650/1 | Louhi, Abigail Williams (Santa), Tezcatlipoca | clears (min 108.5%) |  |  |
| 56986 | 94138650/1 | Xu Fu, Durgā, Altria Caster | clears (min 119.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 57602 | 94138650/1 | Abigail Williams (Santa), Jeanne d'Arc (Archer), Altria Caster | clears (min 100.5%) |  |  |
| 73505 | 94139114/1 | Phantasmoon, Abigail Williams (Summer), Koyanskaya of Dark | wave 1: wave not cleared, 41.8% HP left |  | Phantasmoon np: held:gainNp |
| 84946 | 94139114/1 | Beowulf, Oberon, Florence Nightingale (Santa), Cnoc na Riabh Yaraändoo | clears (min 131.1%) |  |  |
| 11340 | 94063912/1 | Morgan, Charlotte Corday (Caster), Koyanskaya of Light, Koyanskaya of Light | clears (min 102.1%) |  |  |
| 14019 | 94063912/1 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 100.6%) |  |  |
| 19492 | 94063911/1 | Mysterious Ranmaru X, Altria Caster, Sakata Kintoki | clears (min 110.6%) |  |  |
| 20073 | 94065551/1 | Cú Chulainn, Koyanskaya of Light, Oberon | clears (min 102.6%) |  |  |
| 20612 | 94068911/1 | Altria Pendragon (Lily), Nemo, Altria Caster, Oberon | clears (min 106.9%) |  |  |
| 20902 | 94068911/1 | Altria Caster, Saito Hajime, Leonardo da Vinci (Ruler), Morgan | clears (min 102.9%) |  |  |
| 26350 | 94068911/1 | Vlad III, Gawain, Altria Caster, Queen Medb | wave 2: wave not cleared, 0.9% HP left |  |  |
| 27005 | 94068911/1 | Katsushika Hokusai (Saber), Morgan, Altria Caster, Oberon | clears (min 100.7%) |  |  |
| 11184 | 94073811/1 | Altria Caster, Saito Hajime, Altria Caster | clears (min 101.8%) |  |  |
| 14252 | 94073811/1 | Nero Claudius (Bride), Altria Caster, Altria Caster, Oberon | clears (min 110.9%) |  |  |
| 14490 | 94073811/1 | Ibuki-Douji (Berserker), Katsushika Hokusai (Saber), Altria Caster, Altria Caster | clears (min 135.7%) |  |  |
| 27076 | 94069712/1 | Ashiya Douman, Sakata Kintoki, Oberon, Zhuge Liang (Lord El-Melloi II) | clears (min 100.0%) |  |  |
| 31274 | 94069712/1 | Illyasviel von Einzbern, Arash, Oberon, William Shakespeare | clears (min 104.8%) |  |  |
| 32127 | 94069712/1 | Helena Blavatsky, Xuanzang Sanzang, Oberon | clears (min 108.1%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 13923 | 94073810/1 | Xu Fu, Ortlinde, Altria Caster, Sima Yi (Reines) | clears (min 102.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 11628 | 94074711/1 | Paul Bunyan, Sakata Kintoki, Kyokutei Bakin, Oberon | clears (min 100.3%) |  |  |
| 13957 | 94074711/1 | Sakata Kintoki, Morgan, Koyanskaya of Light, Oberon | clears (min 106.6%) |  |  |
| 36567 | 94074710/1 | Archetype: EARTH, Siegfried, Oberon | clears (min 102.9%) |  | Archetype: EARTH np: held:gainNp |
| 37110 | 94074710/1 | Archetype: EARTH, Siegfried, Oberon | clears (min 107.3%) |  | Archetype: EARTH np: held:gainNp |
| 26963 | 94082614/1 | Koyanskaya of Light, Cú Chulainn, Koyanskaya of Light | clears (min 103.1%) |  |  |
| 25119 | 94082614/1 | Ibuki-Douji (Berserker), Lady Avalon, Altria Caster | clears (min 123.8%) |  |  |
| 20027 | 94087108/1 | Thrúd, Altria Caster, Altria Caster | clears (min 108.7%) |  |  |
| 72569 | 94087108/1 | Voyager, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 124.0%) |  | Voyager np: held:gainNp |
| 32346 | 94082609/1 | Archetype: EARTH, Koyanskaya of Light, Larva/Tiamat | clears (min 112.8%) |  | Archetype: EARTH np: held:gainNp |
| 23529 | 94087109/1 | Nero Claudius (Bride), Senji Muramasa, Altria Caster, Zhuge Liang (Lord El-Melloi II) | clears (min 111.7%) |  |  |
| 33305 | 94087109/1 | Penthesilea, Oberon, Oberon | clears (min 100.1%) |  |  |
| 31515 | 94088111/1 | Morgan, Altria Caster, Altria Caster, Oberon | clears (min 100.6%) |  |  |
| 26382 | 94088110/1 | Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Taigong Wang, Cnoc na Riabh Yaraändoo, Tristan, Asclepius | clears (min 101.5%) |  |  |
| 50368 | 94090208/1 | Taigong Wang, Sakata Kintoki (Rider), Habetrot, Cnoc na Riabh Yaraändoo | clears (min 122.5%) |  |  |
| 22214 | 94090325/1 | Nitocris (Alter), Oberon, Tamamo-no-Mae | clears (min 102.1%) |  |  |
| 33993 | 94091610/1 | Edmond Dantès, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler), Scáthach-Skadi | clears (min 113.2%) |  |  |
| 55947 | 94091610/1 | Kama (Avenger), Altria Caster, Lady Avalon | clears (min 106.6%) |  | Kama (Avenger) s3: cond:powerUp |
| 33310 | 94095710/1 | Archetype: EARTH, Tezcatlipoca, Oberon | clears (min 102.4%) |  |  |
| 62791 | 94095710/1 | Mélusine, Oberon, Chen Gong | wave 2: f0 NP gauge below 100% |  |  |
| 56644 | 94091609/1 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 116.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 57085 | 94091609/1 | Voyager, Queen Medb, Oberon | clears (min 101.4%) |  | Voyager np: held:gainNp |
| 32140 | 94095803/1 | Ortlinde, Altria Caster, Elisabeth Báthory | clears (min 101.1%) |  |  |
| 64368 | 94095806/1 | Tezcatlipoca, Aozaki Aoko, Altria Caster, Sizuki Soujyuro, Amor (Caren), Sugitani Zenjubou | clears (min 107.3%) |  | Amor (Caren) passive: cond:atkUp |
| 32398 | 94095809/1 | Ibuki-Douji (Berserker), Mary Anning, Altria Caster | clears (min 103.3%) |  |  |
| 32636 | 94095809/1 | Scáthach-Skadi (Ruler), Charlemagne, Scáthach-Skadi | clears (min 110.3%) |  |  |
| 32841 | 94095809/1 | Ryougi Shiki (Saber), Altria Caster, Altria Caster | clears (min 121.7%) |  |  |
| 59412 | 94095809/1 | Tezcatlipoca, Yamato Takeru, Sima Yi (Reines) | clears (min 110.5%) |  |  |
| 33036 | 94095824/1 | Thrúd, Xu Fu, Altria Caster | clears (min 112.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37680 | 94095707/1 | Kukulcan, Koyanskaya of Light, Koyanskaya of Light, Scáthach-Skadi (Ruler) | clears (min 1141.2%) |  |  |
| 57762 | 94095821/1 | Altria Pendragon (Archer), Altria Caster, Xu Fu | clears (min 129.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 63349 | 94095821/1 | Altria Pendragon (Archer), Ishtar (Rider), Altria Caster, Chloe von Einzbern, Ryougi Shiki (Assassin), Gray | clears (min 145.7%) |  |  |
| 67065 | 94096909/1 | Aesc the Rain Witch, Ortlinde, Altria Caster | clears (min 102.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 67071 | 94096909/1 | Mélusine, Altria Caster, Chloe von Einzbern | clears (min 130.8%) |  |  |
| 66366 | 94096910/1 | Taigong Wang, Sizuki Soujyuro, Oberon, Scáthach-Skadi (Ruler) | clears (min 100.3%) |  |  |
| 66746 | 94096907/1 | Leonardo da Vinci (Ruler), Nemo (Santa), Altria Caster | clears (min 106.7%) |  | Nemo (Santa) s1: held:atkUp |
| 67410 | 94096907/1 | Habetrot, Altria Caster, Xu Fu | clears (min 113.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37418 | 94097714/1 | Sodom's Beast/Draco, Ibuki-Douji (Berserker), Altria Caster | clears (min 101.4%) |  |  |
| 67287 | 94097713/1 | Jason, Altria Caster, Altria Caster | clears (min 102.5%) |  |  |
| 38205 | 94098809/1 | Habetrot, Altria Caster, Altria Caster, Mary Anning | clears (min 102.9%) |  |  |
| 38529 | 94098809/1 | Leonardo da Vinci, Altria Caster, Lady Avalon | clears (min 100.0%) |  |  |
| 40287 | 94098809/1 | Taigong Wang, Queen Medb, Oberon | clears (min 102.0%) |  |  |
| 60246 | 94098809/1 | Taigong Wang, Suzuka Gozen (Vacay), Sakata Kintoki (Rider) | clears (min 100.3%) |  |  |
| 42076 | 94099811/1 | Ibuki-Douji (Berserker), Altria Caster, Altria Caster | clears (min 102.5%) |  |  |
| 52711 | 94099811/1 | Edmond Dantès, Scáthach-Skadi, Scáthach-Skadi (Ruler), Xu Fu | clears (min 100.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 49977 | 94101309/1 | William Shakespeare, Cú Chulainn, Koyanskaya of Light | clears (min 106.7%) |  |  |
| 50214 | 94101309/1 | Nitocris, Xuanzang Sanzang, Oberon | clears (min 100.0%) |  |  |
| 57161 | 94101309/1 | Xuanzang Sanzang, Ashiya Douman, Koyanskaya of Light | clears (min 100.0%) |  |  |
| 43153 | 94099809/1 | Aesc the Rain Witch, Koyanskaya of Light, Koyanskaya of Light | clears (min 328.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 73539 | 94099810/1 | Tezcatlipoca, Archetype: EARTH, Tezcatlipoca | clears (min 112.1%) |  |  |
| 73799 | 94099810/1 | Lady Avalon, Thrúd, Altria Caster | clears (min 104.2%) |  |  |
| 79782 | 94101308/1 | Kazuradrop, Ashiya Douman, Kazuradrop | clears (min 100.0%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 67586 | 94136713/1 | Koyanskaya of Light, Hephaistíon, Kukulcan | clears (min 106.4%) |  |  |
| 68102 | 94136712/1 | Tezcatlipoca, Altria Caster, Xu Fu | clears (min 133.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 81473 | 94136712/1 | Ortlinde, Xu Fu, Altria Caster | clears (min 102.8%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 82366 | 94143913/1 | Jeanne d'Arc (Alter), Chloe von Einzbern, Mélusine, Oberon | clears (min 100.0%) |  |  |
| 106428 | 94143913/1 | Altria Caster, Mysterious Ranmaru X, Oberon | clears (min 100.1%) |  |  |
| 106429 | 94143913/1 | Altria Caster, Mysterious Ranmaru X, Altria Caster | clears (min 104.6%) |  |  |
| 66676 | 94143911/1 | Edmond Dantès, Scáthach-Skadi, Scáthach-Skadi (Ruler) | clears (min 215.4%) |  |  |
| 107291 | 94143911/1 | Altria Caster, Ibuki-Douji (Berserker), Altria Caster, Altria Caster | clears (min 102.7%) |  |  |
| 22986 | 94074420/1 | Oberon, Ashiya Douman, Oberon | not built: quest: unsupported quest: wave 3 清少納言 passive: buff wavestartFunction |  |  |
| 12628 | 94074416/1 | Queen Medb, Arjuna (Alter), Ashiya Douman, Oberon | not built: quest: unsupported quest: wave 3 マンドリカルド passive: buff wavestartFunction |  |  |
| 27639 | 94074404/1 | Nitocris, Morgan, Mary Anning, Oberon | not built: quest: unsupported quest: wave 3 アナスタシア＆ヴィイ passive: buff wavestartFunction |  |  |
| 32990 | 94074428/1 | Hephaistíon, Koyanskaya of Dark, Oberon, Billy the Kid | clears (min 102.5%) |  |  |
| 12574 | 94074424/1 | Koyanskaya of Dark, Mélusine, Oberon | not built: quest: unsupported quest: wave 3 マーリン passive: buff wavestartFunction |  |  |
| 20453 | 94088705/1 | Altria Caster, Altria Caster, Vlad III, Tamamo-no-Mae | wave 3: f2 NP gauge below 100% |  |  |
| 21589 | 94088705/1 | Baobhan Sith, Ashiya Douman, Ashiya Douman, Oberon | clears (min 100.0%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 26420 | 94088705/1 | Altria Caster, Altria Caster, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 27010 | 94088705/1 | Hephaistíon, Lady Avalon, Oberon | clears (min 105.2%) |  |  |
| 30506 | 94088705/1 | Ashiya Douman, Baobhan Sith, Scáthach-Skadi (Ruler), Oberon | clears (min 100.0%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 32185 | 94088725/1 | Vlad III, Ashiya Douman, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 43567 | 94088725/1 | Brynhild, Oberon, Ashiya Douman | clears (min 100.0%) |  |  |
| 36274 | 94088720/1 | Ashiya Douman, Siegfried, Oberon | clears (min 100.0%) |  |  |
| 40580 | 94088720/1 | Ashiya Douman, Siegfried, Oberon | clears (min 100.0%) |  |  |
| 44319 | 94088720/1 | Altria Caster, Charlotte Corday (Caster), Altria Caster, Oberon, Chloe von Einzbern | clears (min 100.0%) |  |  |
| 66997 | 94088720/1 | Siegfried, Nitocris, Miss Crane, Leonardo da Vinci (Ruler), Oberon | clears (min 100.0%) |  | Miss Crane s1: cond:gainStar |
| 67008 | 94088720/1 | Katsushika Hokusai (Saber), Altria Caster, Oberon, Oberon, Chloe von Einzbern | clears (min 104.7%) |  |  |
| 21594 | 94088710/1 | Altria Caster, Ortlinde, Altria Caster, Oberon | clears (min 102.8%) |  |  |
| 21600 | 94088710/1 | Ashiya Douman, Semiramis, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 21737 | 94088710/1 | Ortlinde, Altria Caster, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 43837 | 94088710/1 | Altria Caster, Ortlinde, Altria Caster, Oberon | clears (min 103.9%) |  |  |
| 65478 | 94088710/1 | Ashiya Douman, Mochizuki Chiyome, Altria Caster, Oberon | clears (min 100.0%) |  |  |
| 43992 | 94088715/1 | Jeanne d'Arc Alter (Berserker), Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler), Oberon, Chloe von Einzbern, Utsumi Erice (Avenger) | clears (min 118.5%) |  |  |
| 21257 | 94088715/1 | Altria Caster, Habetrot, Altria Caster, Oberon | clears (min 130.8%) |  |  |
| 37876 | 94088715/1 | Nemo, Habetrot, Zhuge Liang (Lord El-Melloi II), Wolfgang Amadeus Mozart, Altria Caster | clears (min 103.1%) |  |  |
| 40696 | 94088715/1 | Taigong Wang, Ozymandias, Scáthach-Skadi (Ruler), Oberon | clears (min 101.5%) |  | Ozymandias s2: rate:atkUp |
| 43180 | 94088715/1 | Ibuki-Douji (Berserker), Altria Caster, Oberon, Altria Caster, Chloe von Einzbern | clears (min 106.0%) |  |  |
| 40703 | 94088729/1 | Cú Chulainn, Koyanskaya of Light, Oberon | clears (min 107.9%) |  |  |
| 41907 | 94088709/1 | Tezcatlipoca, Oberon, Ashiya Douman | clears (min 100.0%) |  |  |
| 44666 | 94088724/1 | Oberon, Ashiya Douman, Altria Caster | clears (min 100.0%) |  |  |
| 38202 | 94088730/1 | Leonardo da Vinci (Ruler), Altria Caster, Chen Gong, Xu Fu, Oberon, Elisa the Nine-Tattooed Dragon | clears (min 110.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 39404 | 94100110/1 | Arash, Altria Caster, Altria Caster, Yui Shousetsu, Tamamo-no-Mae, Chloe von Einzbern | clears (min 103.6%) |  |  |
| 39837 | 94100125/1 | Archetype: EARTH, Oberon, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 39858 | 94100125/1 | Larva/Tiamat, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 70731 | 94100125/1 | Zhuge Liang (Lord El-Melloi II), Aesc the Rain Witch, Chen Gong, Ryougi Shiki (Assassin), Thomas Edison | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 70867 | 94100125/1 | Hibiki & Chikagi, Xuanzang Sanzang, Scáthach-Skadi (Ruler), Oberon | clears (min 100.1%) |  |  |
| 39771 | 94100120/1 | Ozymandias, Habetrot, Altria Caster, Leonardo da Vinci (Ruler), Oberon | clears (min 105.4%) |  | Ozymandias s2: rate:atkUp |
| 39911 | 94100120/1 | Altria Caster, Ibuki-Douji (Berserker), Altria Caster | clears (min 100.8%) |  |  |
| 68962 | 94100120/1 | Nemo, Hibiki & Chikagi, Cnoc na Riabh Yaraändoo, Oberon, Aŋra Mainiiu | clears (min 105.4%) |  |  |
| 39557 | 94100115/1 | Tezcatlipoca, Rama, Altria Caster, Oberon | clears (min 100.5%) |  |  |
| 50962 | 94100115/1 | Sakata Kintoki, Charlemagne, Oberon | clears (min 104.9%) |  |  |
| 70333 | 94100115/1 | Altria Pendragon (Alter), Altria Caster, Zhuge Liang (Lord El-Melloi II), Oberon, Chloe von Einzbern | clears (min 105.4%) |  |  |
| 40099 | 94100114/1 | Saito Hajime, Oberon, Altria Caster, Altria Caster | clears (min 102.8%) |  |  |
| 82611 | 93000003/3 | Paracelsus von Hohenheim, Avicebron, Archetype: EARTH | clears (min 884.3%) |  | Archetype: EARTH np: held:gainNp |
| 82612 | 93000003/3 | Nitocris, Cú Chulainn, Mélusine | clears (min 666.6%) |  |  |
| 82614 | 93000003/3 | Nitocris, Cú Chulainn, U-Olga Marie | clears (min 1354.1%) |  |  |
| 82615 | 93000003/3 | Nitocris, Cú Chulainn, Nitocris (Alter) | clears (min 1207.7%) |  |  |
| 82616 | 93000003/3 | Nitocris, Cú Chulainn, Solomon | clears (min 1217.2%) |  |  |
| 87110 | 93000003/3 | Lord Logres, Oberon | clears (min 2269.2%) |  |  |
| 25457 | 93000007/3 | Arash, Eric Bloodaxe, Spartacus, Zhuge Liang (Lord El-Melloi II) | clears (min 140.9%) |  |  |
| 87114 | 93000007/3 | Lord Logres, Oberon | clears (min 361.7%) |  |  |
| 99787 | 93000007/3 | Archetype: EARTH, Archetype: EARTH, Utsumi Erice | clears (min 106.5%) |  |  |
| 113348 | 93000007/3 | Aesc the Rain Witch, Koyanskaya of Dark, Typhon Ephemeros | clears (min 495.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87123 | 93000106/3 | Lord Logres, Oberon | clears (min 188.1%) |  |  |
| 87976 | 93000106/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 116.1%) |  |  |
| 20226 | 93000001/3 | Space Ishtar, Ptolemaîos, UDK-Barghest, Oberon | clears (min 2213.0%) |  |  |
| 20237 | 93000001/3 | Space Ishtar, Ptolemaîos, UDK-Barghest, Oberon | clears (min 2213.0%) |  |  |
| 87111 | 93000004/3 | Lord Logres, Oberon | clears (min 1168.9%) |  |  |
| 44259 | 93000108/3 | Aesc the Rain Witch, Koyanskaya of Dark, Lu Bu Fengxian | clears (min 108.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 49285 | 93000108/3 | Kotomine Kirei, Altria Caster, Paracelsus von Hohenheim | clears (min 102.0%) |  |  |
| 61740 | 93000108/3 | Oberon, Phantasmoon, Spartacus | clears (min 113.6%) |  | Phantasmoon np: held:gainNp |
| 87151 | 93000108/3 | Lord Logres, Oberon, Spartacus | clears (min 100.5%) |  |  |
| 47768 | 93000006/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 137.4%) |  |  |
| 87113 | 93000006/3 | Lord Logres, Oberon | clears (min 430.1%) |  |  |
| 47770 | 93000008/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 100.8%) |  |  |
| 87107 | 93000008/3 | Lord Logres, Oberon | clears (min 161.3%) |  |  |
| 87118 | 93000101/3 | Lord Logres, Oberon | clears (min 1076.8%) |  |  |
| 87112 | 93000005/3 | Lord Logres, Oberon | clears (min 499.2%) |  |  |
| 47774 | 93000102/3 | Paracelsus von Hohenheim, Cú Chulainn, Avicebron | wave 3: wave not cleared, 2.3% HP left |  |  |
| 87119 | 93000102/3 | Lord Logres, Oberon | clears (min 229.8%) |  |  |
| 47775 | 93000103/3 | Paracelsus von Hohenheim, Cú Chulainn, Avicebron | clears (min 104.3%) |  |  |
| 87120 | 93000103/3 | Lord Logres, Oberon | clears (min 229.8%) |  |  |
| 47781 | 93000109/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 108.4%) |  |  |
| 87124 | 93000109/3 | Lord Logres, Oberon | clears (min 208.5%) |  |  |
| 87977 | 93000109/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 175.1%) |  |  |
| 47782 | 93000110/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 164.4%) |  |  |
| 87125 | 93000110/3 | Lord Logres, Oberon | clears (min 362.2%) |  |  |
| 111548 | 93000110/3 | Morgan, Koyanskaya of Light, Morgan | clears (min 496.3%) |  |  |
| 47783 | 93000105/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 100.7%) |  |  |
| 87122 | 93000105/3 | Lord Logres, Oberon | clears (min 102.1%) |  |  |
| 87996 | 93000105/3 | William Shakespeare, Solomon, Oberon | clears (min 101.0%) |  |  |
| 87126 | 93000107/3 | Lord Logres, Oberon | clears (min 128.9%) |  |  |
| 47787 | 93000202/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 495.6%) |  |  |
| 87129 | 93000202/3 | Lord Logres, Oberon | clears (min 1528.9%) |  |  |
| 47788 | 93000203/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 510.8%) |  |  |
| 87130 | 93000203/3 | Lord Logres, Oberon | clears (min 885.5%) |  |  |
| 47789 | 93000204/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 413.5%) |  |  |
| 87131 | 93000204/3 | Lord Logres, Oberon | clears (min 1260.9%) |  |  |
| 47792 | 93000206/3 | Cú Chulainn, Paracelsus von Hohenheim, Ptolemaîos | clears (min 100.2%) |  |  |
| 87134 | 93000206/3 | Lord Logres, Oberon | clears (min 128.4%) |  |  |
| 87985 | 93000206/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 110.1%) |  |  |
| 47794 | 93000201/3 | Avicebron, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.4%) |  |  |
| 87128 | 93000201/3 | Lord Logres, Oberon | clears (min 134.0%) |  |  |
| 87982 | 93000201/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 116.7%) |  |  |
| 47962 | 93000104/3 | Ashiya Douman, Cú Chulainn, Paracelsus von Hohenheim | clears (min 101.2%) |  |  |
| 87121 | 93000104/3 | Lord Logres, Oberon | clears (min 107.8%) |  |  |
| 87994 | 93000104/3 | William Shakespeare, Solomon, Oberon | clears (min 108.3%) |  |  |
| 47963 | 93000205/3 | Ashiya Douman, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.9%) |  |  |
| 87132 | 93000205/3 | Lord Logres, Oberon | clears (min 141.1%) |  |  |
| 87997 | 93000205/3 | William Shakespeare, Solomon, Oberon | clears (min 100.9%) |  |  |
| 25162 | 93000306/3 | Mélusine, Tezcatlipoca, Altria Caster | clears (min 136.0%) |  |  |
| 41667 | 93000306/3 | Altria Caster, Tezcatlipoca, Altria Caster | clears (min 576.7%) |  |  |
| 47966 | 93000306/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.8%) |  |  |
| 47967 | 93000306/3 | Cú Chulainn, Ashiya Douman, Scáthach-Skadi (Ruler) | wave 2: wave not cleared, 0.1% HP left |  |  |
| 57095 | 93000306/3 | Archetype: EARTH, Iyo, Kotomine Kirei | clears (min 111.0%) |  | Archetype: EARTH np: held:gainNp |
| 62902 | 93000306/3 | Nitocris (Alter), Ashiya Douman, Oberon | clears (min 122.0%) |  |  |
| 47799 | 93000301/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 124.9%) |  |  |
| 59764 | 93000301/3 | Archetype: EARTH, Avicebron, Arjuna | clears (min 174.2%) |  | Archetype: EARTH np: held:gainNp |
| 66499 | 93000301/3 | Daikokuten, Helena Blavatsky, Cnoc na Riabh Yaraändoo, Mash Kyrielight | clears (min 162.6%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 75642 | 93000301/3 | Cú Chulainn, Paracelsus von Hohenheim, Ashiya Douman | clears (min 100.0%) |  |  |
| 82607 | 93000301/3 | Paracelsus von Hohenheim, Avicebron, Archetype: EARTH | clears (min 158.2%) |  | Archetype: EARTH np: held:gainNp |
| 25312 | 93000408/3 | Senji Muramasa, Altria Caster, Leonardo da Vinci (Ruler), Kiichi Hogen | clears (min 178.7%) |  |  |
| 28523 | 93000408/3 | Senji Muramasa, Altria Caster, Barghest, Martha (Santa) | clears (min 106.0%) |  |  |
| 28600 | 93000408/3 | Altria Caster, Altria Pendragon, Chen Gong, Oberon | clears (min 106.3%) |  |  |
| 32440 | 93000408/3 | Oberon, Archetype: EARTH, Demon King Nobunaga | wave 3: wave not cleared, 18.1% HP left |  | Demon King Nobunaga s1: cond:atkUp; Archetype: EARTH np: held:gainNp |
| 47830 | 93000408/3 | Cú Chulainn, Koyanskaya of Light, Nero Claudius (Bride) | clears (min 100.5%) |  |  |
| 47831 | 93000408/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 50247 | 93000408/3 | Kazuradrop, Kazuradrop, Ashiya Douman | clears (min 100.0%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 48687 | 93000405/3 | Taigong Wang, Oberon, Sakata Kintoki (Rider) | clears (min 101.2%) |  |  |
| 87153 | 93000405/3 | Lord Logres, Oberon, Spartacus | clears (min 100.8%) |  |  |
| 47818 | 93000401/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 165.0%) |  |  |
| 87140 | 93000401/3 | Lord Logres, Oberon | clears (min 140.3%) |  |  |
| 44260 | 93000312/3 | Aesc the Rain Witch, Koyanskaya of Dark, Arash | clears (min 107.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47815 | 93000312/3 | Tawara Touta, Tezcatlipoca, Tezcatlipoca | clears (min 105.9%) |  |  |
| 47971 | 93000312/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 109.1%) |  |  |
| 86485 | 93000312/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 110.8%) |  |  |
| 88002 | 93000312/3 | William Shakespeare, Solomon, Oberon | clears (min 101.9%) |  |  |
| 47829 | 93000407/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.1%) |  |  |
| 53662 | 93000407/3 | Cú Chulainn, William Shakespeare, Koyanskaya of Light | clears (min 100.5%) |  |  |
| 74154 | 93000407/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.9%) |  |  |
| 74408 | 93000407/3 | Jade Rabbit, Altria Caster, Xu Fu | wave 1: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 47584 | 93000406/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paris | clears (min 100.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47976 | 93000406/3 | Cú Chulainn, Hephaistíon, Oberon | clears (min 100.2%) |  |  |
| 50050 | 93000406/3 | Ashiya Douman, Kazuradrop, Kazuradrop | clears (min 100.0%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 87154 | 93000406/3 | Lord Logres, Oberon, Spartacus | clears (min 100.6%) |  |  |
| 88020 | 93000406/3 | William Shakespeare, Solomon, Oberon | clears (min 101.3%) |  |  |
| 47793 | 93000207/3 | Avicebron, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.4%) |  |  |
| 87135 | 93000207/3 | Lord Logres, Oberon | clears (min 119.9%) |  |  |
| 87987 | 93000207/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 104.4%) |  |  |
| 47795 | 93000208/3 | Avicebron, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.2%) |  |  |
| 87136 | 93000208/3 | Lord Logres, Oberon | clears (min 104.1%) |  |  |
| 87988 | 93000208/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 102.0%) |  |  |
| 47796 | 93000209/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 227.3%) |  |  |
| 69929 | 93000209/3 | Cú Chulainn, Koyanskaya of Light, Koyanskaya of Light | clears (min 1687.3%) |  |  |
| 87133 | 93000209/3 | Lord Logres, Oberon | clears (min 109.0%) |  |  |
| 47797 | 93000210/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 121.9%) |  |  |
| 87137 | 93000210/3 | Lord Logres, Oberon | clears (min 246.2%) |  |  |
| 47798 | 93000211/3 | Hephaistíon, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.3%) |  |  |
| 87139 | 93000211/3 | Lord Logres, Oberon | clears (min 102.4%) |  |  |
| 87990 | 93000211/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 100.6%) |  |  |
| 47800 | 93000302/3 | Archetype: EARTH, Cú Chulainn, Paracelsus von Hohenheim | clears (min 105.7%) |  | Archetype: EARTH np: held:gainNp |
| 77723 | 93000302/3 | Archetype: EARTH, Paracelsus von Hohenheim, Oberon | clears (min 100.3%) |  | Archetype: EARTH np: held:gainNp |
| 87991 | 93000302/3 | William Shakespeare, Solomon, Oberon | clears (min 108.6%) |  |  |
| 47802 | 93000303/3 | Avicebron, Paracelsus von Hohenheim | clears (min 100.9%) |  |  |
| 47964 | 93000303/3 | Ashiya Douman, Paracelsus von Hohenheim | clears (min 102.4%) |  |  |
| 87992 | 93000303/3 | Solomon, Oberon | clears (min 101.5%) |  |  |
| 47804 | 93000304/3 | Avicebron, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.8%) |  |  |
| 59020 | 93000304/3 | Altria Caster, Tezcatlipoca, Altria Caster | clears (min 278.7%) |  |  |
| 87998 | 93000304/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 101.1%) |  |  |
| 47805 | 93000305/3 | Avicebron, Cú Chulainn, Paracelsus von Hohenheim | clears (min 100.7%) |  |  |
| 87999 | 93000305/3 | Solomon, Cú Chulainn, William Shakespeare | clears (min 106.2%) |  |  |
| 47809 | 93000307/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 100.4%) |  |  |
| 74150 | 93000307/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 109.4%) |  |  |
| 47811 | 93000308/3 | Habetrot, Altria Caster, Paracelsus von Hohenheim | clears (min 101.1%) |  |  |
| 47968 | 93000308/3 | Habetrot, Oberon, Cú Chulainn | clears (min 104.1%) |  |  |
| 65836 | 93000308/3 | Altria Caster, Avicebron, Habetrot | clears (min 101.6%) |  |  |
| 74151 | 93000308/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.6%) |  |  |
| 47812 | 93000309/3 | Habetrot, Altria Caster, Paracelsus von Hohenheim | clears (min 124.1%) |  |  |
| 74152 | 93000309/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 101.9%) |  |  |
| 47814 | 93000311/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 101.9%) |  |  |
| 88359 | 93000311/3 | U-Olga Marie, Koyanskaya of Light, William Shakespeare | clears (min 102.4%) |  |  |
| 47819 | 93000402/3 | Cú Chulainn, Paracelsus von Hohenheim, Avicebron | clears (min 101.2%) |  |  |
| 87152 | 93000402/3 | Lord Logres, Oberon, Spartacus | clears (min 105.1%) |  |  |
| 88018 | 93000402/3 | William Shakespeare, Solomon, Oberon | clears (min 104.5%) |  |  |
| 47820 | 93000403/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 47972 | 93000403/3 | Cú Chulainn, Avicebron, Ashiya Douman | wave 2: wave not cleared, 8.3% HP left |  |  |
| 87142 | 93000403/3 | Lord Logres, Oberon | clears (min 123.6%) |  |  |
| 88019 | 93000403/3 | William Shakespeare, Solomon, Oberon | clears (min 100.7%) |  |  |
| 88363 | 93000403/3 | Bartholomew Roberts, U-Olga Marie, Oberon | clears (min 100.6%) |  |  |
| 47969 | 93000310/3 | Habetrot, Oberon, Cú Chulainn | clears (min 100.1%) |  |  |
| 31624 | 93000509/3 | Katsushika Hokusai (Saber), Archetype: EARTH, Altria Caster | clears (min 106.5%) |  | Archetype: EARTH np: held:gainNp |
| 33618 | 93000509/3 | Tezcatlipoca, Bedivere, Tezcatlipoca | clears (min 100.1%) |  |  |
| 39093 | 93000509/3 | Oberon, Ashiya Douman, Oberon | clears (min 113.5%) |  |  |
| 39094 | 93000509/3 | Oberon, Bedivere, Oberon | clears (min 101.0%) |  |  |
| 45697 | 93000509/3 | Paracelsus von Hohenheim, Hephaistíon, Oberon | clears (min 109.0%) |  |  |
| 25481 | 93000601/3 | Kyokutei Bakin, Taigong Wang, Taigong Wang | clears (min 131.9%) |  | Kyokutei Bakin s3: cond:atkUp trigger:attackAfterFunction |
| 25756 | 93000601/3 | Nemo, Voyager, Archetype: EARTH | clears (min 102.7%) |  | Archetype: EARTH np: held:gainNp; Voyager np: held:gainNp |
| 25759 | 93000601/3 | Habetrot, Sakata Kintoki, Oberon | clears (min 140.9%) |  |  |
| 40391 | 93000601/3 | Aesc the Rain Witch, Koyanskaya of Dark, Caenis (Rider) | clears (min 110.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 45698 | 93000601/3 | Archetype: EARTH, Sakata Kintoki (Rider), Ishtar (Rider) | clears (min 108.9%) |  |  |
| 46427 | 93000606/3 | Paracelsus von Hohenheim, Gilgamesh, Altria Caster | clears (min 104.0%) |  |  |
| 47891 | 93000606/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 103.4%) |  |  |
| 74413 | 93000606/3 | Jade Rabbit, Altria Caster, Paracelsus von Hohenheim | wave 2: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 87195 | 93000606/3 | Lord Logres, Oberon, Spartacus | clears (min 102.4%) |  |  |
| 14743 | 93000610/3 | Taigong Wang, Tezcatlipoca, Tezcatlipoca | clears (min 106.9%) |  |  |
| 14745 | 93000610/3 | Taigong Wang, Archetype: EARTH, Archetype: EARTH | clears (min 100.5%) |  | Archetype: EARTH np: held:gainNp |
| 22887 | 93000610/3 | Paracelsus von Hohenheim, Oberon, Habetrot, Elisa the Nine-Tattooed Dragon | clears (min 106.0%) |  |  |
| 23385 | 93000610/3 | Taigong Wang, Jacques de Molay, Helena Blavatsky | clears (min 139.3%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 25380 | 93000610/3 | Oberon, Cú Chulainn, Francis Drake, Martha (Santa) | clears (min 100.0%) |  |  |
| 25440 | 93000610/3 | Koyanskaya of Dark, Oberon, Koyanskaya of Dark | clears (min 106.5%) |  |  |
| 31847 | 93000610/3 | Taigong Wang, Tezcatlipoca, Tezcatlipoca | clears (min 101.3%) |  |  |
| 11595 | 93000409/3 | Morgan, Chen Gong, Altria Caster, Zhuge Liang (Lord El-Melloi II), Nero Claudius (Bride), Mash Kyrielight | clears (min 206.7%) |  |  |
| 21307 | 93000409/3 | Ibuki-Douji (Berserker), Altria Caster, Xu Fu | clears (min 121.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 47835 | 93000409/3 | Ishtar (Rider), Scáthach-Skadi (Ruler), Archetype: EARTH | clears (min 100.4%) |  |  |
| 47978 | 93000409/3 | Archetype: EARTH, Oberon, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 74412 | 93000409/3 | Jade Rabbit, Altria Caster, Xu Fu | wave 1: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 88294 | 93000409/3 | Lord Logres, Oberon, Bartholomew Roberts | clears (min 100.8%) |  |  |
| 32365 | 93000603/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 208.4%) |  |  |
| 31998 | 93000603/3 | Tezcatlipoca, Tezcatlipoca, Bartholomew Roberts | clears (min 143.7%) |  |  |
| 32367 | 93000603/3 | Paracelsus von Hohenheim, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 32368 | 93000603/3 | Aesc the Rain Witch, Sen-no-Rikyu, Zhuge Liang (Lord El-Melloi II) | clears (min 114.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32370 | 93000603/3 | Aesc the Rain Witch, Sen-no-Rikyu, Taigong Wang | clears (min 100.7%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 34223 | 93000603/3 | Archetype: EARTH, Oberon, Arash | clears (min 101.7%) |  | Archetype: EARTH np: held:gainNp |
| 27719 | 93000507/3 | Mélusine, Avicebron, Oberon | clears (min 100.5%) |  |  |
| 35729 | 93000507/3 | Gilgamesh, Medusa, Tezcatlipoca | clears (min 101.1%) |  |  |
| 35730 | 93000507/3 | Tezcatlipoca, Gareth, Tezcatlipoca | clears (min 102.0%) |  |  |
| 37538 | 93000507/3 | Helena Blavatsky, Oberon, Penthesilea | clears (min 107.1%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 47245 | 93000507/3 | Gareth, Tezcatlipoca, Tezcatlipoca | clears (min 102.0%) |  |  |
| 49306 | 93000507/3 | Taigong Wang, Don Quixote, Taigong Wang | clears (min 105.4%) |  |  |
| 47997 | 93000513/3 | Ptolemaîos, Aesc the Rain Witch, Oberon | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47998 | 93000513/3 | Archetype: EARTH, Oberon, Asagami Fujino | clears (min 100.2%) |  |  |
| 50576 | 93000513/3 | Ptolemaîos, Gilgamesh, Oberon | clears (min 100.7%) |  |  |
| 87171 | 93000513/3 | Lord Logres, Oberon, Paris | clears (min 100.1%) |  |  |
| 88060 | 93000513/3 | William Shakespeare, Solomon, Oberon | clears (min 100.4%) |  |  |
| 27234 | 93000502/3 | Archetype: EARTH, Koyanskaya of Dark, Oberon | clears (min 118.0%) |  | Archetype: EARTH np: held:gainNp |
| 47841 | 93000502/3 | Yamato Takeru, Altria Caster, Paracelsus von Hohenheim | clears (min 101.5%) |  |  |
| 50249 | 93000502/3 | Kazuradrop, Kazuradrop, Avicebron | clears (min 103.5%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 74156 | 93000502/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.1%) |  |  |
| 86486 | 93000502/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 120.8%) |  |  |
| 87158 | 93000502/3 | Lord Logres, Oberon | clears (min 114.5%) |  |  |
| 88023 | 93000502/3 | William Shakespeare, Solomon, Oberon | clears (min 104.9%) |  |  |
| 47890 | 93000605/3 | Katsushika Hokusai, Altria Caster, Xu Fu | clears (min 100.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48006 | 93000605/3 | Aesc the Rain Witch, Morgan, Oberon | clears (min 110.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87194 | 93000605/3 | Lord Logres, Oberon, Spartacus | clears (min 112.8%) |  |  |
| 88035 | 93000605/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 47416 | 93000504/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 50252 | 93000504/3 | Kazuradrop, Kazuradrop, Geronimo | clears (min 100.1%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 87160 | 93000504/3 | Lord Logres, Oberon, Spartacus | clears (min 100.3%) |  |  |
| 32359 | 93000506/3 | Paracelsus von Hohenheim, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 32360 | 93000506/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 151.9%) |  |  |
| 32361 | 93000506/3 | Aesc the Rain Witch, Sen-no-Rikyu, Zhuge Liang (Lord El-Melloi II) | clears (min 121.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 38675 | 93000506/3 | Archetype: EARTH, Cú Chulainn, Ashiya Douman | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 45769 | 93000506/3 | Gilgamesh, Helena Blavatsky, Oberon | clears (min 101.3%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 47430 | 93000506/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 104.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47984 | 93000506/3 | Avicebron, Cú Chulainn, Ashiya Douman | clears (min 100.0%) |  |  |
| 55533 | 93000506/3 | Ereshkigal, Tezcatlipoca, Edmond Dantès | clears (min 110.9%) |  | Ereshkigal np: cond:deathUp |
| 33471 | 93000611/3 | Morgan, Archetype: EARTH, Oberon | clears (min 108.1%) |  | Archetype: EARTH np: held:gainNp |
| 44068 | 93000611/3 | Ptolemaîos, Morgan, William Shakespeare | clears (min 102.0%) |  |  |
| 47908 | 93000611/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 109.4%) |  |  |
| 49757 | 93000611/3 | Kuonji Alice, Sen-no-Rikyu, Oberon | clears (min 100.2%) |  |  |
| 76427 | 93000611/3 | Tezcatlipoca, Tezcatlipoca, Elisa the Nine-Tattooed Dragon | clears (min 137.3%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 87199 | 93000611/3 | Lord Logres, Oberon, Spartacus | clears (min 101.3%) |  |  |
| 88037 | 93000611/3 | Solomon, Oberon | clears (min 101.3%) |  |  |
| 88397 | 93000611/3 | U-Olga Marie, Koyanskaya of Light, Bartholomew Roberts | clears (min 100.7%) |  |  |
| 42039 | 93000608/3 | Mary Anning, Altria Caster, Altria Caster | clears (min 111.5%) |  |  |
| 46431 | 93000608/3 | Alessandro di Cagliostro, Gilgamesh, Altria Caster | clears (min 100.6%) |  |  |
| 47902 | 93000608/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48009 | 93000608/3 | Cú Chulainn, Mélusine, Oberon | clears (min 100.6%) |  |  |
| 74415 | 93000608/3 | Jade Rabbit, Altria Caster, Paracelsus von Hohenheim | wave 2: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 86490 | 93000608/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 108.1%) |  |  |
| 87197 | 93000608/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.4%) |  |  |
| 88036 | 93000608/3 | William Shakespeare, Solomon, Oberon | clears (min 104.5%) |  |  |
| 47897 | 93000607/3 | Aesc the Rain Witch, Koyanskaya of Dark, Lu Bu Fengxian | clears (min 100.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48007 | 93000607/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.1%) |  |  |
| 74162 | 93000607/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.2%) |  |  |
| 87207 | 93000607/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.1%) |  |  |
| 88271 | 93000607/3 | Solomon, Oberon, Medea | clears (min 100.3%) |  |  |
| 47266 | 93000602/3 | Aesc the Rain Witch, Koyanskaya of Dark, Ushiwakamaru | clears (min 100.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48689 | 93000602/3 | Sakata Kintoki (Rider), Taigong Wang, Archetype: EARTH | clears (min 100.4%) |  | Archetype: EARTH np: held:gainNp |
| 48791 | 93000602/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.3%) |  |  |
| 87191 | 93000602/3 | Lord Logres, Oberon, Robin Hood | clears (min 100.5%) |  |  |
| 47270 | 93000604/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48005 | 93000604/3 | Archetype: EARTH, Oberon, Bedivere | clears (min 102.4%) |  | Archetype: EARTH np: held:gainNp |
| 48792 | 93000604/3 | Habetrot, Sizuki Soujyuro, Oberon | clears (min 100.4%) |  |  |
| 87193 | 93000604/3 | Lord Logres, Oberon, Spartacus | clears (min 101.7%) |  |  |
| 47243 | 93000503/3 | Aesc the Rain Witch, Koyanskaya of Dark, Salome | wave 2: wave not cleared, 4.9% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47980 | 93000503/3 | Cú Chulainn, Hephaistíon, Oberon | clears (min 100.7%) |  |  |
| 47981 | 93000503/3 | Archetype: EARTH, Oberon, Bedivere | clears (min 104.7%) |  | Archetype: EARTH np: held:gainNp |
| 61741 | 93000503/3 | Oberon, Phantasmoon, Spartacus | clears (min 100.1%) |  | Phantasmoon np: held:gainNp |
| 86487 | 93000503/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 102.6%) |  |  |
| 87159 | 93000503/3 | Lord Logres, Oberon | clears (min 101.3%) |  |  |
| 47275 | 93000510/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 101.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 47990 | 93000510/3 | Archetype: EARTH, Oberon, Bedivere | clears (min 100.8%) |  | Archetype: EARTH np: held:gainNp |
| 47991 | 93000510/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 101.1%) |  |  |
| 61747 | 93000510/3 | Oberon, Phantasmoon, Spartacus | clears (min 100.6%) |  | Phantasmoon np: held:gainNp |
| 87169 | 93000510/3 | Lord Logres, Oberon | clears (min 100.3%) |  |  |
| 88030 | 93000510/3 | William Shakespeare, Solomon, Oberon | clears (min 100.6%) |  |  |
| 47836 | 93000501/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.6%) |  |  |
| 47979 | 93000501/3 | Avicebron, Ashiya Douman, William Shakespeare | clears (min 100.0%) |  |  |
| 50248 | 93000501/3 | Kazuradrop, Kazuradrop | clears (min 102.0%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 74155 | 93000501/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.7%) |  |  |
| 87156 | 93000501/3 | Lord Logres, Oberon, Spartacus | clears (min 100.5%) |  |  |
| 88022 | 93000501/3 | Solomon, Oberon | clears (min 101.3%) |  |  |
| 88371 | 93000501/3 | U-Olga Marie, Koyanskaya of Light | clears (min 101.1%) |  |  |
| 47846 | 93000505/3 | Murasaki Shikibu, Altria Caster, Gilgamesh | clears (min 101.1%) |  |  |
| 47983 | 93000505/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.6%) |  |  |
| 58914 | 93000505/3 | Ashiya Douman, Circe, Oberon | clears (min 100.0%) |  |  |
| 87206 | 93000505/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.2%) |  |  |
| 88269 | 93000505/3 | Lord Logres, Oberon, Medea | clears (min 100.3%) |  |  |
| 88270 | 93000505/3 | Solomon, Oberon, Medea | clears (min 100.8%) |  |  |
| 47855 | 93000508/3 | Thrúd, Altria Caster, Xu Fu | clears (min 103.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 47856 | 93000508/3 | Aesc the Rain Witch, Koyanskaya of Dark, Jaguar Warrior | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47987 | 93000508/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.1%) |  |  |
| 47988 | 93000508/3 | Archetype: EARTH, Oberon, Bartholomew Roberts | clears (min 100.1%) |  | Archetype: EARTH np: held:gainNp |
| 61745 | 93000508/3 | Oberon, Phantasmoon, Spartacus | clears (min 100.3%) |  | Phantasmoon np: held:gainNp |
| 87162 | 93000508/3 | Lord Logres, Oberon | clears (min 100.2%) |  |  |
| 88025 | 93000508/3 | William Shakespeare, Solomon, Oberon | clears (min 105.2%) |  |  |
| 47992 | 93000511/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.2%) |  |  |
| 47993 | 93000511/3 | Aesc the Rain Witch, Oberon, Yu Mei-ren (Lancer) | clears (min 104.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 61748 | 93000511/3 | Oberon, Phantasmoon, Spartacus | clears (min 100.1%) |  | Phantasmoon np: held:gainNp |
| 87165 | 93000511/3 | Lord Logres, Oberon, Euryale | clears (min 100.2%) |  |  |
| 88059 | 93000511/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 47999 | 93000514/3 | Mélusine, Oberon, Sizuki Soujyuro | clears (min 101.1%) |  |  |
| 48000 | 93000514/3 | Aesc the Rain Witch, Oberon, Yu Mei-ren (Lancer) | clears (min 108.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 88062 | 93000514/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
| 28882 | 93000612/3 | Zhang Jue, Baobhan Sith, Archetype: EARTH, Jinako Carigiri | clears (min 111.9%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 27359 | 93000609/3 | Ashiya Douman, Elisabeth Báthory (Cinderella), Oberon | clears (min 109.1%) |  |  |
| 31406 | 93000609/3 | Paul Bunyan, Sakata Kintoki, Cnoc na Riabh Yaraändoo | clears (min 114.2%) |  |  |
| 32713 | 93000609/3 | Sakata Kintoki (Rider), Zhuge Liang (Lord El-Melloi II), Archetype: EARTH | clears (min 101.2%) |  |  |
| 37624 | 93000609/3 | Abigail Williams (Summer), Oberon, Ozymandias | clears (min 129.8%) |  | Ozymandias s2: rate:atkUp |
| 42042 | 93000609/3 | Sakata Kintoki (Rider), Cnoc na Riabh Yaraändoo, Paracelsus von Hohenheim | clears (min 102.0%) |  |  |
| 47904 | 93000609/3 | Aesc the Rain Witch, Koyanskaya of Dark, Kijyo Koyo | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32445 | 93000613/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 107.5%) |  | Archetype: EARTH np: held:gainNp |
| 48016 | 93000613/3 | Ptolemaîos, Oberon, Sizuki Soujyuro | clears (min 100.7%) |  |  |
| 48514 | 93000613/3 | Ptolemaîos, Altria Caster, Euryale | clears (min 102.3%) |  |  |
| 48746 | 93000613/3 | Ptolemaîos, Oberon, Sodom's Beast/Draco | wave 1: wave not cleared, 3.2% HP left |  |  |
| 56989 | 93000613/3 | Ptolemaîos, Chloe von Einzbern, Oberon | clears (min 100.6%) |  |  |
| 57758 | 93000613/3 | Euryale, Tenochtitlan, Oberon | clears (min 113.4%) |  | Tenochtitlan s2: cond:defDown |
| 25109 | 93000614/3 | Oberon, Larva/Tiamat, Mélusine, Koyanskaya of Dark | wave 3: wave not cleared, 0.9% HP left |  |  |
| 32442 | 93000614/3 | Tezcatlipoca, Ibuki-Douji (Berserker), Koyanskaya of Dark | clears (min 103.1%) |  |  |
| 35713 | 93000614/3 | Paracelsus von Hohenheim, Ibuki-Douji (Berserker), Altria Caster | clears (min 120.2%) |  |  |
| 45520 | 93000614/3 | Ibuki-Douji (Berserker), Larva/Tiamat, Ereshkigal | clears (min 100.6%) |  | Ereshkigal np: cond:deathUp |
| 47274 | 93000614/3 | Ibuki-Douji (Berserker), Altria Caster, Xu Fu | clears (min 100.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 37716 | 93000713/3 | Mélusine, Xuanzang Sanzang, Oberon | clears (min 110.4%) |  |  |
| 47276 | 93000713/3 | Aesc the Rain Witch, Koyanskaya of Dark, Cú Chulainn (Prototype) | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48034 | 93000713/3 | Archetype: EARTH, Oberon, Asagami Fujino | clears (min 100.9%) |  |  |
| 51132 | 93000713/3 | Abigail Williams, Ashiya Douman, Oberon | clears (min 101.7%) |  |  |
| 57225 | 93000713/3 | Asagami Fujino, Tezcatlipoca, Tezcatlipoca | clears (min 117.3%) |  |  |
| 12904 | 93000701/3 | Habetrot, Mélusine, Merlin, Oberon | clears (min 131.4%) |  |  |
| 32411 | 93000701/3 | Tezcatlipoca, Taigong Wang, Larva/Tiamat | clears (min 109.9%) |  |  |
| 38451 | 93000701/3 | Tezcatlipoca, Gray, Voyager | clears (min 119.5%) |  |  |
| 47923 | 93000701/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48021 | 93000701/3 | Tezcatlipoca, Oberon, Spartacus | clears (min 101.7%) |  |  |
| 49286 | 93000701/3 | Shuten-Douji, Semiramis, Locusta, Archetype: EARTH | wave 3: wave not cleared, 1.9% HP left |  | Archetype: EARTH np: held:gainNp |
| 57841 | 93000701/3 | Altria Caster, Hildr, Sen-no-Rikyu | clears (min 174.0%) |  |  |
| 74204 | 93000701/3 | Scáthach-Skadi (Ruler), Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler) | clears (min 207.4%) |  |  |
| 32413 | 93000710/3 | Oberon, Cú Chulainn, Illyasviel von Einzbern | clears (min 102.9%) |  |  |
| 41651 | 93000710/3 | Chen Gong, Altria Caster, Xu Fu, Wu Zetian (Caster), Paracelsus von Hohenheim | clears (min 100.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48031 | 93000710/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 101.0%) |  |  |
| 62944 | 93000710/3 | Murasaki Shikibu, Altria Caster, Altria Caster | clears (min 102.3%) |  |  |
| 65560 | 93000710/3 | Koyanskaya of Dark, Aesc the Rain Witch, Sizuki Soujyuro | wave 2: wave not cleared, 2.0% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 76418 | 93000710/3 | Tezcatlipoca, Tezcatlipoca, Shuten-Douji (Caster) | clears (min 102.8%) |  |  |
| 11901 | 93000707/3 | Koyanskaya of Light, Morgan, Koyanskaya of Light, Oberon | clears (min 130.5%) |  |  |
| 25843 | 93000707/3 | Larva/Tiamat, Habetrot, Oberon, Koyanskaya of Light | clears (min 117.9%) |  |  |
| 32363 | 93000707/3 | Altria Caster, Kama (Avenger), Paracelsus von Hohenheim | clears (min 103.7%) |  | Kama (Avenger) s3: cond:powerUp |
| 32364 | 93000707/3 | Altria Caster, Ibuki-Douji (Berserker), Paracelsus von Hohenheim | clears (min 109.8%) |  |  |
| 48028 | 93000707/3 | Archetype: EARTH, Oberon, Gray | clears (min 100.1%) |  |  |
| 57834 | 93000707/3 | Altria Caster, Hildr, Sen-no-Rikyu | clears (min 103.6%) |  |  |
| 32372 | 93000709/3 | Aesc the Rain Witch, Koyanskaya of Dark, Siegfried | clears (min 108.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47942 | 93000709/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48030 | 93000709/3 | Cú Chulainn, Nitocris, Oberon | clears (min 100.0%) |  |  |
| 55537 | 93000709/3 | Ereshkigal, Tezcatlipoca, Altria Pendragon | clears (min 136.6%) |  | Ereshkigal np: cond:deathUp |
| 76408 | 93000709/3 | Tezcatlipoca, Tezcatlipoca, Altria Pendragon (Lily) | clears (min 149.9%) |  |  |
| 78601 | 93000709/3 | Mélusine, Chloe von Einzbern, Altria Caster | clears (min 115.0%) |  |  |
| 21783 | 93000708/3 | Sessyoin Kiara (Moon Cancer), Tamamo-no-Mae, Arash, Oberon | wave 3: wave not cleared, 16.0% HP left |  | Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp |
| 23647 | 93000708/3 | Oberon, Taigong Wang, Ishtar | clears (min 125.8%) |  | Ishtar s2: rate:mark |
| 25173 | 93000708/3 | Oberon, Cú Chulainn, Ishtar | clears (min 119.8%) |  | Ishtar s2: rate:mark |
| 32454 | 93000708/3 | Aesc the Rain Witch, Koyanskaya of Dark, Durgā | clears (min 100.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32455 | 93000708/3 | Altria Caster, Ibuki-Douji (Berserker), Paracelsus von Hohenheim | clears (min 120.9%) |  |  |
| 37524 | 93000708/3 | Xu Fu, Thrúd, Tamamo-no-Mae, Altria Caster | clears (min 103.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 12586 | 93000712/3 | Tezcatlipoca, Beowulf, Tezcatlipoca | clears (min 100.0%) |  |  |
| 31568 | 93000712/3 | Tezcatlipoca, Tenochtitlan, Tezcatlipoca | clears (min 103.7%) |  | Tenochtitlan s2: cond:defDown |
| 31742 | 93000712/3 | Tezcatlipoca, Oberon, "First Hassan" | wave 3: wave not cleared, 4.2% HP left |  | "First Hassan" s1: cond:cardUp |
| 31982 | 93000712/3 | Altria Caster, Habetrot, Kriemhild, Siegfried | clears (min 100.5%) |  |  |
| 37108 | 93000712/3 | Tezcatlipoca, Ryougi Shiki (Assassin), Tezcatlipoca | clears (min 108.8%) |  |  |
| 37217 | 93000712/3 | Sakata Kintoki, Tezcatlipoca, Tezcatlipoca | clears (min 100.4%) |  |  |
| 40767 | 93000712/3 | Locusta, Suzuka Gozen (Vacay), Sima Yi (Reines), Oberon | clears (min 102.0%) |  |  |
| 46100 | 93000714/3 | Edmond Dantès, Scáthach-Skadi (Ruler), Chloe von Einzbern, Scáthach-Skadi (Ruler), Paul Bunyan, Arash | clears (min 108.5%) |  |  |
| 19609 | 93000714/3 | Yu Mei-ren, Oberon, Ashiya Douman | wave 2: wave not cleared, 77.6% HP left |  |  |
| 20278 | 93000714/3 | Arjuna (Alter), Ashiya Douman, Oberon | clears (min 112.7%) |  |  |
| 46803 | 93000714/3 | Ibuki-Douji (Berserker), Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 101.0%) |  |  |
| 46805 | 93000714/3 | Thrúd, Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 101.1%) |  |  |
| 48036 | 93000714/3 | Gray, Oberon, Ashiya Douman | clears (min 101.0%) |  |  |
| 40198 | 93000702/3 | Tezcatlipoca, Shuten-Douji (Caster), Tezcatlipoca | clears (min 158.6%) |  |  |
| 48022 | 93000702/3 | Archetype: EARTH, Oberon, Sizuki Soujyuro | clears (min 101.3%) |  |  |
| 57178 | 93000702/3 | Sodom's Beast/Draco, Larva/Tiamat, Oberon | clears (min 107.2%) |  |  |
| 57835 | 93000702/3 | Tezcatlipoca, Tezcatlipoca, Illyasviel von Einzbern | clears (min 113.5%) |  |  |
| 68575 | 93000702/3 | Tezcatlipoca, Tezcatlipoca, Shuten-Douji (Caster) | clears (min 123.8%) |  |  |
| 87208 | 93000702/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.1%) |  |  |
| 46337 | 93000703/3 | Thrúd, Altria Caster, Xu Fu | clears (min 103.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 57836 | 93000703/3 | Altria Caster, Hildr, Nero Claudius (Bride) | clears (min 139.0%) |  |  |
| 87373 | 93000703/3 | Lord Logres, Oberon, Darius III | clears (min 100.1%) |  |  |
| 112062 | 93000703/3 | Ereshkigal, Altria Caster, Koyanskaya of Light, Oberon | clears (min 138.8%) |  | Ereshkigal np: cond:deathUp |
| 40263 | 93000706/3 | Aesc the Rain Witch, Koyanskaya of Dark, Gilles de Rais | clears (min 100.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 45654 | 93000706/3 | Thrúd, Tezcatlipoca, Tezcatlipoca | clears (min 109.0%) |  |  |
| 46456 | 93000706/3 | Thrúd, Altria Caster, Gilgamesh | clears (min 107.0%) |  |  |
| 47931 | 93000706/3 | Aesc the Rain Witch, Koyanskaya of Dark, Paul Bunyan | clears (min 100.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 47934 | 93000706/3 | Ptolemaîos, Altria Caster, Xu Fu | clears (min 102.7%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48027 | 93000706/3 | Cú Chulainn, Avicebron, Oberon | wave 2: wave not cleared, 0.8% HP left |  |  |
| 50065 | 93000706/3 | Kazuradrop, Kazuradrop, Suzuka Gozen (Vacay) | clears (min 100.3%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 50067 | 93000706/3 | Kuonji Alice, Scáthach-Skadi (Ruler), Avicebron | clears (min 100.8%) |  |  |
| 46449 | 93000705/3 | Tezcatlipoca, Tezcatlipoca, Nezha | clears (min 100.4%) |  |  |
| 48026 | 93000705/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 50256 | 93000705/3 | Kazuradrop, Kazuradrop, Geronimo | clears (min 100.1%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 57843 | 93000705/3 | Tezcatlipoca, Tezcatlipoca, Vritra | clears (min 111.5%) |  |  |
| 86492 | 93000705/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 100.1%) |  |  |
| 87211 | 93000705/3 | Lord Logres, Oberon, Spartacus | clears (min 100.0%) |  |  |
| 88063 | 93000705/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
| 46466 | 93000711/3 | Locusta, Gilgamesh, Tezcatlipoca | clears (min 100.1%) |  |  |
| 87222 | 93000711/3 | Lord Logres, Oberon, Charles-Henri Sanson | clears (min 105.9%) |  |  |
| 46733 | 93000704/3 | Tezcatlipoca, Altria Caster, Xu Fu | clears (min 102.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 46736 | 93000704/3 | Thrúd, Altria Caster, Xu Fu | clears (min 111.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48025 | 93000704/3 | Archetype: EARTH, Tezcatlipoca, Ashiya Douman | clears (min 100.0%) |  |  |
| 50254 | 93000704/3 | Kazuradrop, Kazuradrop, Geronimo | clears (min 103.6%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 57837 | 93000704/3 | Tezcatlipoca, Tezcatlipoca, Richard I | clears (min 107.5%) |  |  |
| 87210 | 93000704/3 | Lord Logres, Oberon | clears (min 100.9%) |  |  |
| 88456 | 93000704/3 | U-Olga Marie, Lord Logres, William Shakespeare | clears (min 100.7%) |  |  |
| 111824 | 93000704/3 | Tezcatlipoca, Barghest, Tezcatlipoca | clears (min 111.4%) |  |  |
| 20791 | 93020204/3 | Tezcatlipoca, Tezcatlipoca, Astraea | clears (min 100.7%) |  |  |
| 21919 | 93020204/3 | Oberon, Mélusine, Illyasviel von Einzbern | clears (min 105.1%) |  |  |
| 21920 | 93020204/3 | Oberon, Archetype: EARTH, Penthesilea | clears (min 105.1%) |  | Archetype: EARTH np: held:gainNp |
| 27000 | 93020110/3 | Oberon, Cú Chulainn, Sakata Kintoki | clears (min 104.1%) |  |  |
| 30093 | 93020110/3 | Mélusine, Jeanne d'Arc (Alter), Oberon | clears (min 109.1%) |  |  |
| 31434 | 93020110/3 | Cú Chulainn, Morgan, Scáthach-Skadi, Oberon | clears (min 103.9%) |  | Cú Chulainn s1: cond:atkUp |
| 31661 | 93020110/3 | Archetype: EARTH, Sakata Kintoki, Oberon | clears (min 117.9%) |  | Archetype: EARTH np: held:gainNp |
| 31740 | 93020110/3 | Scáthach-Skadi (Ruler), Pārvatī, Scáthach-Skadi | clears (min 116.3%) |  |  |
| 11419 | 93020103/3 | Ereshkigal, Koyanskaya of Light, Koyanskaya of Light | clears (min 326.1%) |  |  |
| 20328 | 93020104/3 | Aesc the Rain Witch, Altria Pendragon Alter (Rider), Oberon | clears (min 103.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 34144 | 93020104/3 | Archetype: EARTH, Bedivere, Oberon | clears (min 116.3%) |  | Archetype: EARTH np: held:gainNp |
| 48067 | 93020104/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.7%) |  |  |
| 62852 | 93020104/3 | Paracelsus von Hohenheim, Jeanne d'Arc (Alter), Oberon | clears (min 100.2%) |  |  |
| 88077 | 93020104/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 88299 | 93020104/3 | Lord Logres, Oberon, Charles-Henri Sanson | clears (min 100.4%) |  |  |
| 88856 | 93020104/3 | Habetrot, Kama, Oberon | wave 3: wave not cleared, 13.5% HP left |  |  |
| 21937 | 93020106/3 | Altria Caster, Ibuki-Douji (Berserker), Altria Caster | clears (min 103.9%) |  |  |
| 32424 | 93020106/3 | Aesc the Rain Witch, Koyanskaya of Dark, Oberon | clears (min 100.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32425 | 93020106/3 | Cú Chulainn, Koyanskaya of Light, Oberon | clears (min 122.9%) |  |  |
| 46998 | 93020106/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 20.6% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 55591 | 93020106/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | clears (min 112.0%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 74416 | 93020106/3 | Jade Rabbit, Altria Caster, Paracelsus von Hohenheim | wave 2: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 77444 | 93020106/3 | Aesc the Rain Witch, Koyanskaya of Light, William Shakespeare | wave 3: wave not cleared, 12.4% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21926 | 93020206/3 | Archetype: EARTH, Morgan, Illyasviel von Einzbern | clears (min 104.5%) |  |  |
| 82096 | 93020206/3 | Ibuki-Douji (Berserker), Altria Caster, Zhuge Liang (Lord El-Melloi II), Oberon | clears (min 121.6%) |  |  |
| 88303 | 93020206/3 | Lord Logres, Oberon, Bedivere | clears (min 100.8%) |  |  |
| 21927 | 93020207/3 | Oberon, Archetype: EARTH, Morgan | clears (min 101.4%) |  | Archetype: EARTH np: held:gainNp |
| 87314 | 93020207/3 | Lord Logres, Oberon, Darius III | clears (min 100.2%) |  |  |
| 94529 | 93020207/3 | Aesc the Rain Witch, Koyanskaya of Dark, Metatron Jeanne | clears (min 101.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 110705 | 93020207/3 | Kuonji Alice, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 155.9%) |  |  |
| 20323 | 93020102/3 | Mélusine, Sakata Kintoki, Oberon | clears (min 117.2%) |  |  |
| 20325 | 93020102/3 | Altria Caster, Arash, Altria Caster, Altria Pendragon (Lancer) | clears (min 107.5%) |  |  |
| 21484 | 93020102/3 | Mélusine, Queen Medb, Merlin, Oberon | clears (min 102.7%) |  |  |
| 21943 | 93020102/3 | Oberon, Archetype: EARTH, Sakata Kintoki | clears (min 117.2%) |  | Archetype: EARTH np: held:gainNp |
| 27264 | 93020102/3 | Gilgamesh, Altria Caster, Tezcatlipoca | clears (min 101.9%) |  |  |
| 37166 | 93020102/3 | Mélusine, Kriemhild, Oberon | clears (min 105.6%) |  |  |
| 39971 | 93020102/3 | Archetype: EARTH, Mary Anning, Oberon | clears (min 128.3%) |  | Archetype: EARTH np: held:gainNp |
| 46477 | 93020102/3 | Ptolemaîos, Altria Caster, Altria Caster | clears (min 100.5%) |  |  |
| 20331 | 93020108/3 | Aesc the Rain Witch, David, Koyanskaya of Dark | clears (min 132.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21603 | 93020108/3 | Oberon, Ashiya Douman, Baobhan Sith | clears (min 104.4%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 21940 | 93020108/3 | Oberon, Archetype: EARTH, Sakata Kintoki | clears (min 111.5%) |  | Archetype: EARTH np: held:gainNp |
| 24798 | 93020108/3 | Tezcatlipoca, Tezcatlipoca, David | clears (min 120.1%) |  |  |
| 30117 | 93020108/3 | Tezcatlipoca, David, Tezcatlipoca | clears (min 120.6%) |  |  |
| 40109 | 93020108/3 | Aesc the Rain Witch, Koyanskaya of Dark, David | clears (min 130.3%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48070 | 93020108/3 | Cú Chulainn, Sizuki Soujyuro, Oberon | clears (min 100.4%) |  |  |
| 48072 | 93020108/3 | Archetype: EARTH, Oberon, Asagami Fujino | clears (min 101.4%) |  |  |
| 21922 | 93020201/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 131.2%) |  | Archetype: EARTH np: held:gainNp |
| 38091 | 93020201/3 | Habetrot, Thrúd, Altria Caster, Gilgamesh | clears (min 101.3%) |  |  |
| 48082 | 93020201/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.2%) |  |  |
| 51056 | 93020201/3 | Tamamo-no-Mae, Thrúd, Altria Caster | clears (min 102.1%) |  |  |
| 86497 | 93020201/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 107.9%) |  |  |
| 88082 | 93020201/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
| 21923 | 93020202/3 | Oberon, Mélusine, Ibuki-Douji | clears (min 104.9%) |  |  |
| 28828 | 93020202/3 | Tezcatlipoca, Gawain, Oberon | clears (min 106.8%) |  |  |
| 88083 | 93020202/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
| 88302 | 93020202/3 | Lord Logres, Oberon, Bartholomew Roberts | clears (min 100.1%) |  |  |
| 21924 | 93020203/3 | Oberon, Archetype: EARTH, Morgan | clears (min 100.9%) |  | Archetype: EARTH np: held:gainNp |
| 47174 | 93020203/3 | Tezcatlipoca, Oberon, Cait Cú MikoCer | clears (min 102.9%) |  | Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp |
| 48084 | 93020203/3 | Ptolemaîos, Oberon, Gilgamesh | clears (min 100.0%) |  |  |
| 51824 | 93020203/3 | Oberon, Voyager, Ishtar | clears (min 100.4%) |  | Ishtar s2: rate:mark |
| 87309 | 93020203/3 | Lord Logres, Oberon, Tawara Touta | clears (min 102.4%) |  |  |
| 88084 | 93020203/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 21925 | 93020205/3 | Oberon, Archetype: EARTH, Archetype: EARTH | clears (min 107.5%) |  | Archetype: EARTH np: held:gainNp |
| 42975 | 93020205/3 | Thrúd, Altria Caster, Oberon | clears (min 109.9%) |  |  |
| 48088 | 93020205/3 | Ibuki-Douji (Berserker), Altria Caster, Cnoc na Riabh Yaraändoo | clears (min 100.2%) |  |  |
| 50071 | 93020205/3 | Huyan Zhuo, Kazuradrop, Kazuradrop | clears (min 100.4%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 66876 | 93020205/3 | Mash Kyrielight, Louhi, Oberon | wave 3: f0 NP gauge below 100% |  | Mash Kyrielight np: cond:atkUp cond:npDmgUp buff:skillRankUp |
| 66877 | 93020205/3 | Mash Kyrielight, Gilgamesh, Oberon | wave 1: wave not cleared, 7.9% HP left |  | Mash Kyrielight np: cond:atkUp cond:npDmgUp buff:skillRankUp |
| 21933 | 93020101/3 | Oberon, Archetype: EARTH, Morgan | clears (min 103.7%) |  | Archetype: EARTH np: held:gainNp |
| 46471 | 93020101/3 | Morgan, Habetrot, Oberon | clears (min 105.3%) |  |  |
| 48052 | 93020101/3 | Avicebron, Nitocris, Ashiya Douman | clears (min 100.0%) |  |  |
| 48054 | 93020101/3 | Kotomine Kirei, Altria Caster, Ashiya Douman | clears (min 100.0%) |  |  |
| 48055 | 93020101/3 | Kotomine Kirei, Altria Caster, Ashiya Douman | wave 3: wave not cleared, 1.3% HP left |  |  |
| 48056 | 93020101/3 | Cú Chulainn, Koyanskaya of Light, Koyanskaya of Light | clears (min 101.3%) |  |  |
| 87293 | 93020101/3 | Lord Logres, Oberon, Bartholomew Roberts | clears (min 100.8%) |  |  |
| 21936 | 93020105/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 149.5%) |  | Archetype: EARTH np: held:gainNp |
| 40105 | 93020105/3 | Aesc the Rain Witch, Koyanskaya of Dark, William Shakespeare | clears (min 136.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 46977 | 93020105/3 | Mélusine, Altria Caster, Xu Fu | clears (min 101.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 46997 | 93020105/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 23.4% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48068 | 93020105/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.4%) |  |  |
| 86496 | 93020105/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 110.2%) |  |  |
| 87298 | 93020105/3 | Lord Logres, Oberon, Paul Bunyan | clears (min 101.0%) |  |  |
| 88079 | 93020105/3 | William Shakespeare, Solomon, Oberon | clears (min 101.0%) |  |  |
| 21939 | 93020107/3 | Oberon, Archetype: EARTH, Morgan | clears (min 104.2%) |  | Archetype: EARTH np: held:gainNp |
| 25160 | 93020107/3 | Archetype: EARTH, Archetype: EARTH, Cait Cú MikoCer, Altria Pendragon (Lily), Altria Pendragon (Alter), Altria Pendragon | clears (min 104.9%) |  | Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp; Archetype: EARTH np: held:gainNp |
| 40108 | 93020107/3 | Aesc the Rain Witch, Koyanskaya of Dark, William Shakespeare | clears (min 113.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48091 | 93020107/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 2: wave not cleared, 1.9% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 24867 | 93020401/3 | Koyanskaya of Light, Nitocris, Koyanskaya of Light | clears (min 100.0%) |  |  |
| 27101 | 93020401/3 | Gilgamesh, Hildr, Altria Caster, Oberon | clears (min 123.1%) |  |  |
| 32410 | 93020401/3 | Mélusine, Ashiya Douman, Nitocris | clears (min 100.0%) |  |  |
| 39235 | 93020401/3 | Aesc the Rain Witch, Koyanskaya of Dark, Larva/Tiamat | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 39427 | 93020401/3 | Aesc the Rain Witch, Larva/Tiamat, Koyanskaya of Light | wave 3: wave not cleared, 5.4% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 38071 | 93020403/3 | Scáthach-Skadi (Ruler), Lancelot, Scáthach-Skadi (Ruler) | clears (min 114.9%) |  |  |
| 21793 | 93020403/3 | Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 131.7%) |  |  |
| 30015 | 93020403/3 | Archetype: EARTH, Suzuka Gozen (Vacay), Oberon | clears (min 101.4%) |  | Archetype: EARTH np: held:gainNp |
| 30182 | 93020403/3 | Gilgamesh, Nemo (Santa), Altria Caster | clears (min 128.9%) |  | Nemo (Santa) s1: held:atkUp |
| 14051 | 93020408/3 | Chacha, Oberon, Sima Yi (Reines), Oberon | clears (min 108.9%) |  | Chacha s3: cond:defDown |
| 21970 | 93020408/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 113.0%) |  | Archetype: EARTH np: held:gainNp |
| 24731 | 93020408/3 | Koyanskaya of Light, Cú Chulainn, Oberon | clears (min 102.2%) |  |  |
| 25688 | 93020408/3 | Cú Chulainn, Habetrot, Oberon, Sima Yi (Reines) | clears (min 113.4%) |  |  |
| 32378 | 93020408/3 | Aesc the Rain Witch, Koyanskaya of Dark, Oberon | clears (min 101.2%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48141 | 93020408/3 | Cú Chulainn, Avicebron, Oberon | clears (min 100.7%) |  |  |
| 20318 | 93020307/3 | Tezcatlipoca, Tezcatlipoca, "First Hassan" | wave 2: wave not cleared, 9.9% HP left |  | "First Hassan" s1: cond:cardUp |
| 20319 | 93020307/3 | Tezcatlipoca, Tezcatlipoca, Jeanne d'Arc (Alter) | clears (min 110.7%) |  | Jeanne d'Arc (Alter) s2: held:atkUp |
| 21953 | 93020307/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 104.3%) |  | Archetype: EARTH np: held:gainNp |
| 30558 | 93020307/3 | Oda Nobunaga, Tezcatlipoca, Tezcatlipoca | clears (min 106.0%) |  |  |
| 39409 | 93020409/3 | Ibuki-Douji (Berserker), Arash, Zhuge Liang (Lord El-Melloi II), Habetrot | clears (min 103.0%) |  |  |
| 21971 | 93020409/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 123.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 33392 | 93020409/3 | Habetrot, Taigong Wang, Oberon | clears (min 105.9%) |  |  |
| 35897 | 93020409/3 | Mordred (Rider), Altria Caster, Tamamo-no-Mae | clears (min 102.2%) |  |  |
| 38439 | 93020409/3 | Oberon, Taigong Wang, Taigong Wang | clears (min 101.4%) |  |  |
| 44693 | 93020409/3 | Ishtar (Rider), Scáthach-Skadi (Ruler), Archetype: EARTH | clears (min 100.7%) |  |  |
| 46004 | 93020409/3 | Mélusine, UDK-Barghest, Oberon, Jaguar Warrior, Chloe von Einzbern, Paul Bunyan | clears (min 101.2%) |  | Mélusine s2: cond:gainStar |
| 46620 | 93020409/3 | Gilgamesh, Ibuki-Douji (Berserker), Altria Caster | clears (min 100.3%) |  |  |
| 21929 | 93020209/3 | Oberon, Mélusine, Morgan | clears (min 111.9%) |  |  |
| 32423 | 93020209/3 | Scáthach-Skadi (Ruler), Sen-no-Rikyu, Scáthach-Skadi (Ruler), Sima Yi (Reines) | clears (min 110.1%) |  |  |
| 37128 | 93020209/3 | Habetrot, Altria Pendragon, Koyanskaya of Light, Koyanskaya of Light | clears (min 103.6%) |  |  |
| 39954 | 93020209/3 | Aesc the Rain Witch, Koyanskaya of Dark, Queen Medb | clears (min 108.5%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar; Queen Medb s2: held:atkUp |
| 43323 | 93020209/3 | Altria Pendragon, Tezcatlipoca, Tezcatlipoca | clears (min 107.2%) |  |  |
| 46520 | 93020209/3 | Tezcatlipoca, Oberon, Cait Cú MikoCer | clears (min 100.8%) |  | Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp |
| 49575 | 93020209/3 | Nero Claudius, Tezcatlipoca, Altria Caster | clears (min 102.8%) |  | Nero Claudius s2: rate:atkUp |
| 56781 | 93020209/3 | Elisa the Nine-Tattooed Dragon, Oberon, Pope Johanna | clears (min 101.3%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 46553 | 93020305/3 | Ibuki-Douji (Berserker), Altria Caster, Paracelsus von Hohenheim | clears (min 101.4%) |  |  |
| 64586 | 93020305/3 | Cú Chulainn, Altria Pendragon (Lancer), Oberon | clears (min 100.4%) |  |  |
| 86504 | 93020305/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 100.3%) |  |  |
| 87330 | 93020305/3 | Lord Logres, Oberon, Spartacus | clears (min 100.4%) |  |  |
| 88093 | 93020305/3 | William Shakespeare, Solomon, Oberon | clears (min 101.3%) |  |  |
| 48130 | 93020404/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.2%) |  |  |
| 84260 | 93020404/3 | Habetrot, Larva/Tiamat, Oberon | clears (min 100.3%) |  |  |
| 87374 | 93020404/3 | Lord Logres, Oberon, Darius III | clears (min 101.9%) |  |  |
| 21964 | 93020405/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 139.4%) |  | Archetype: EARTH np: held:gainNp |
| 22706 | 93020405/3 | Koyanskaya of Dark, Wu Zetian (Caster), Koyanskaya of Dark | clears (min 101.8%) |  |  |
| 28640 | 93020405/3 | Habetrot, Nitocris, Ashiya Douman | wave 1: wave not cleared, 4.0% HP left |  |  |
| 28641 | 93020405/3 | Habetrot, Nitocris, Ashiya Douman | wave 1: wave not cleared, 4.6% HP left |  |  |
| 47589 | 93020405/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.4%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48133 | 93020405/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 48134 | 93020405/3 | Avicebron, Cú Chulainn, Ashiya Douman | clears (min 100.0%) |  |  |
| 21948 | 93020304/3 | Altria Caster, Durgā, Xu Fu | clears (min 147.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 27908 | 93020304/3 | Jeanne d'Arc (Archer), Altria Caster, Xu Fu | clears (min 109.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 42727 | 93020304/3 | Ereshkigal, Durgā, Altria Caster | clears (min 107.8%) |  | Ereshkigal np: cond:deathUp |
| 42730 | 93020304/3 | Durgā, Ptolemaîos, Altria Caster | clears (min 118.5%) |  |  |
| 63794 | 93020304/3 | Tawara Touta, Tezcatlipoca, Tezcatlipoca | clears (min 103.7%) |  |  |
| 76430 | 93020304/3 | Tezcatlipoca, Tezcatlipoca, Tawara Touta | clears (min 117.3%) |  |  |
| 77902 | 93020304/3 | Durgā, Xu Fu, Altria Caster | clears (min 106.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 11247 | 93020308/3 | Habetrot, Baobhan Sith, Oberon, Gray | clears (min 102.1%) |  | Baobhan Sith s3: func:gainHpFromTargets |
| 20281 | 93020308/3 | Archetype: EARTH, Astraea, Oberon | clears (min 140.5%) |  |  |
| 20322 | 93020308/3 | Tezcatlipoca, Tezcatlipoca, Ozymandias | clears (min 105.0%) |  |  |
| 21956 | 93020308/3 | Oberon, Archetype: EARTH, Ozymandias | clears (min 112.6%) |  | Ozymandias s2: rate:atkUp; Archetype: EARTH np: held:gainNp |
| 32210 | 93020308/3 | Locusta, Elisa the Nine-Tattooed Dragon, Tezcatlipoca | clears (min 100.9%) |  | Elisa the Nine-Tattooed Dragon s1: held:npDmgUp |
| 11254 | 93020410/3 | Taigong Wang, Helena Blavatsky, Taigong Wang | clears (min 108.2%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 46757 | 93020410/3 | Ibuki-Douji (Berserker), Altria Caster, Gilgamesh | clears (min 103.9%) |  |  |
| 68395 | 93020410/3 | Aesc the Rain Witch, Leonardo da Vinci, Altria Caster | clears (min 100.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87382 | 93020410/3 | Lord Logres, Oberon, Darius III | clears (min 100.6%) |  |  |
| 21955 | 93020309/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 106.1%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 44692 | 93020309/3 | Daikokuten, Scáthach-Skadi (Ruler), Scáthach-Skadi (Ruler) | clears (min 107.8%) |  |  |
| 46982 | 93020309/3 | Gilgamesh, Murasaki Shikibu, Altria Caster | clears (min 101.3%) |  |  |
| 47080 | 93020309/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 22.8% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48123 | 93020309/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 102.2%) |  |  |
| 74169 | 93020309/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.7%) |  |  |
| 87340 | 93020309/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.5%) |  |  |
| 12791 | 93020208/3 | Ibuki-Douji (Berserker), Altria Caster, Xu Fu | clears (min 100.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 13051 | 93020208/3 | Koyanskaya of Dark, Siegfried, Oberon | clears (min 126.5%) |  |  |
| 13589 | 93020208/3 | Zhuge Liang (Lord El-Melloi II), Voyager, Siegfried, Oberon | clears (min 113.7%) |  |  |
| 21928 | 93020208/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 101.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 49766 | 93020208/3 | Tezcatlipoca, Oberon, Siegfried | clears (min 102.7%) |  |  |
| 21957 | 93020306/3 | Oberon, Archetype: EARTH, Bedivere | clears (min 111.4%) |  | Archetype: EARTH np: held:gainNp |
| 47241 | 93020306/3 | Cú Chulainn, Abigail Williams, Oberon | wave 2: wave not cleared, 33.1% HP left |  |  |
| 48114 | 93020306/3 | Cú Chulainn, Hephaistíon, Oberon | clears (min 100.8%) |  |  |
| 48115 | 93020306/3 | Aesc the Rain Witch, Koyanskaya of Dark, Beni-Enma | clears (min 100.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87333 | 93020306/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.1%) |  |  |
| 88272 | 93020306/3 | Solomon, Oberon, Cú Chulainn | clears (min 100.6%) |  |  |
| 21965 | 93020411/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 115.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 46630 | 93020411/3 | Gilgamesh, Ibuki-Douji (Berserker), Altria Caster | clears (min 102.1%) |  |  |
| 48151 | 93020411/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.7%) |  |  |
| 87383 | 93020411/3 | Lord Logres, Oberon, Darius III | clears (min 100.3%) |  |  |
| 11263 | 93020211/3 | Taigong Wang, Ereshkigal, Oberon | clears (min 101.4%) |  |  |
| 12686 | 93020211/3 | Scheherazade, Altria Caster, Altria Caster | clears (min 103.6%) |  |  |
| 12716 | 93020211/3 | Altria Pendragon, Oberon, Oberon | clears (min 100.4%) |  |  |
| 12717 | 93020211/3 | Gilgamesh, Oberon, Oberon | clears (min 157.2%) |  |  |
| 12844 | 93020211/3 | Billy the Kid, Cú Chulainn, Habetrot, Oberon, Bartholomew Roberts | clears (min 101.0%) |  |  |
| 12847 | 93020211/3 | Sakata Kintoki (Rider), Cú Chulainn, Habetrot, Oberon, Bartholomew Roberts | clears (min 119.8%) |  |  |
| 21931 | 93020211/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 138.5%) |  | Archetype: EARTH np: held:gainNp |
| 22891 | 93020211/3 | Archetype: EARTH, Karna, Oberon | clears (min 149.0%) |  | Archetype: EARTH np: held:gainNp |
| 12793 | 93020212/3 | Ibuki-Douji (Berserker), Altria Caster, Xu Fu | clears (min 100.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 21932 | 93020212/3 | Oberon, Archetype: EARTH, Francis Drake | clears (min 102.8%) |  | Archetype: EARTH np: held:gainNp |
| 38679 | 93020212/3 | Oberon, Morgan, Koyanskaya of Dark | clears (min 101.8%) |  |  |
| 39095 | 93020212/3 | Oberon, Habetrot, Altria Caster | clears (min 107.6%) |  |  |
| 39096 | 93020212/3 | Oberon, Habetrot, Altria Caster | clears (min 116.5%) |  |  |
| 45067 | 93020212/3 | Scáthach-Skadi (Ruler), Ishtar (Rider), Scáthach-Skadi, Sen-no-Rikyu | clears (min 115.8%) |  |  |
| 48101 | 93020212/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.2%) |  |  |
| 48102 | 93020212/3 | Gilgamesh, Oberon, Ibuki-Douji (Berserker) | clears (min 100.6%) |  |  |
| 21968 | 93020407/3 | Tezcatlipoca, Tezcatlipoca, Gray | clears (min 162.4%) |  |  |
| 47590 | 93020407/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48140 | 93020407/3 | Avicebron, Cú Chulainn, Ashiya Douman | wave 1: wave not cleared, 10.4% HP left |  |  |
| 50350 | 93020407/3 | Ashiya Douman, Nitocris | clears (min 100.0%) |  |  |
| 88097 | 93020407/3 | William Shakespeare, Solomon, Oberon | clears (min 100.0%) |  |  |
| 88307 | 93020407/3 | Lord Logres, Oberon, Bartholomew Roberts | clears (min 100.5%) |  |  |
| 21967 | 93020406/3 | Oberon, Archetype: EARTH, Altria Pendragon | clears (min 117.8%) |  | Archetype: EARTH np: held:gainNp |
| 25412 | 93020406/3 | Arash, Altria Pendragon, Oberon, Koyanskaya of Light | clears (min 111.4%) |  |  |
| 34699 | 93020406/3 | Tomoe Gozen (Saber), Nero Claudius (Bride), Altria Caster, Lady Avalon | clears (min 109.1%) |  |  |
| 48712 | 93020406/3 | Gilgamesh, Yamato Takeru, Oberon | clears (min 100.6%) |  |  |
| 65338 | 93020406/3 | Arash, Oberon, Ryougi Shiki (Saber), Habetrot, Attila the San(ta) | clears (min 105.3%) |  |  |
| 86506 | 93020406/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 109.2%) |  |  |
| 87376 | 93020406/3 | Lord Logres, Oberon | clears (min 101.0%) |  |  |
| 88096 | 93020406/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
| 20862 | 93020301/3 | Tezcatlipoca, Altria Pendragon (Lily), Tezcatlipoca | clears (min 101.6%) |  |  |
| 21945 | 93020301/3 | Oberon, Archetype: EARTH, Ibuki-Douji | clears (min 126.8%) |  | Archetype: EARTH np: held:gainNp |
| 46639 | 93020301/3 | Yamato Takeru, Altria Caster, Paracelsus von Hohenheim | clears (min 100.1%) |  |  |
| 48104 | 93020301/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 48105 | 93020301/3 | Cú Chulainn, Paracelsus von Hohenheim, Ashiya Douman | wave 1: wave not cleared, 0.7% HP left |  |  |
| 48106 | 93020301/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.0%) |  |  |
| 74417 | 93020301/3 | Jade Rabbit, Altria Caster, Paracelsus von Hohenheim | wave 2: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 86498 | 93020301/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 110.1%) |  |  |
| 48095 | 93020210/3 | Archetype: EARTH, Oberon, Sizuki Soujyuro | clears (min 101.9%) |  |  |
| 48299 | 93020210/3 | Archetype: EARTH, Dobrynya Nikitich (Lancer), Oberon | clears (min 106.3%) |  | Archetype: EARTH np: held:gainNp |
| 76512 | 93020210/3 | Tezcatlipoca, Tezcatlipoca, Cú Chulainn (Prototype) | clears (min 100.4%) |  |  |
| 87316 | 93020210/3 | Lord Logres, Oberon, Harada Sanosuke | clears (min 100.3%) |  |  |
| 88087 | 93020210/3 | William Shakespeare, Solomon, Oberon | clears (min 102.4%) |  |  |
| 21946 | 93020302/3 | Oberon, Archetype: EARTH, Morgan | clears (min 102.2%) |  | Archetype: EARTH np: held:gainNp |
| 48108 | 93020302/3 | Gilgamesh, Yamato Takeru, Altria Caster | clears (min 100.9%) |  |  |
| 87325 | 93020302/3 | Lord Logres, Oberon, Spartacus | clears (min 102.7%) |  |  |
| 88090 | 93020302/3 | William Shakespeare, Solomon, Oberon | clears (min 103.4%) |  |  |
| 21947 | 93020303/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 109.3%) |  | Archetype: EARTH np: held:gainNp |
| 46545 | 93020303/3 | Ptolemaîos, Altria Caster, Paracelsus von Hohenheim | clears (min 102.1%) |  |  |
| 63163 | 93020303/3 | Archetype: EARTH, Chloe von Einzbern, Durgā | clears (min 161.3%) |  |  |
| 87327 | 93020303/3 | Lord Logres, Oberon, Spartacus | clears (min 100.1%) |  |  |
| 88091 | 93020303/3 | William Shakespeare, Solomon, Oberon | clears (min 100.4%) |  |  |
| 21980 | 93030202/3 | Oberon, Archetype: EARTH, Gilgamesh | clears (min 121.3%) |  | Archetype: EARTH np: held:gainNp |
| 25498 | 93030202/3 | Avicebron, Cú Chulainn, Ashiya Douman | clears (min 100.0%) |  |  |
| 28585 | 93030202/3 | Arash, Tezcatlipoca, Tezcatlipoca | clears (min 115.9%) |  |  |
| 28777 | 93030202/3 | Space Ishtar, Nitocris, Archetype: EARTH | clears (min 100.0%) |  | Space Ishtar s3: rate:cardUp; Archetype: EARTH np: held:gainNp; Space Ishtar s3: held:cardUp |
| 13136 | 93030212/3 | Aesc the Rain Witch, Thomas Edison, Oberon | clears (min 217.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 22010 | 93030212/3 | Oberon, Archetype: EARTH, Morgan | clears (min 106.9%) |  | Archetype: EARTH np: held:gainNp |
| 30813 | 93030212/3 | Altria Caster, Taisui Xingjun, Xu Fu, Altria Caster | clears (min 191.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 32474 | 93030212/3 | Aesc the Rain Witch, Sen-no-Rikyu, Oberon | clears (min 136.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32476 | 93030212/3 | Oberon, Cú Chulainn, Morgan | clears (min 124.2%) |  |  |
| 48188 | 93030212/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.6%) |  |  |
| 48189 | 93030212/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 48190 | 93030212/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | clears (min 100.8%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 21986 | 93030206/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 111.6%) |  | Archetype: EARTH np: held:gainNp |
| 26062 | 93030206/3 | Avicebron, Habetrot, Ashiya Douman | clears (min 100.0%) |  |  |
| 28804 | 93030206/3 | Avicebron, Archetype: EARTH, Nitocris | clears (min 100.0%) |  | Archetype: EARTH np: held:gainNp |
| 37149 | 93030206/3 | Ibuki-Douji (Berserker), Altria Caster, Gilgamesh, Xu Fu | clears (min 126.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48164 | 93030206/3 | Oberon, Tezcatlipoca, Arash | clears (min 100.5%) |  |  |
| 48168 | 93030206/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.5%) |  |  |
| 86511 | 93030206/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 104.1%) |  |  |
| 88103 | 93030206/3 | William Shakespeare, Solomon, Oberon | clears (min 100.6%) |  |  |
| 21884 | 93030303/3 | Tezcatlipoca, Tezcatlipoca, Arthur Pendragon (Prototype) | clears (min 107.5%) |  |  |
| 30711 | 93030303/3 | Tezcatlipoca, Thrúd, Tezcatlipoca | clears (min 116.6%) |  |  |
| 30713 | 93030303/3 | Chloe von Einzbern, Cú Chulainn, Koyanskaya of Light | clears (min 105.6%) |  |  |
| 32481 | 93030303/3 | Taigong Wang, Arthur Pendragon (Prototype), Tezcatlipoca | clears (min 115.7%) |  |  |
| 32483 | 93030303/3 | Koyanskaya of Dark, Kukulcan, Tezcatlipoca | clears (min 110.2%) |  |  |
| 33678 | 93030303/3 | Larva/Tiamat, Avicebron, Oberon | clears (min 100.1%) |  |  |
| 11251 | 93030214/3 | Arash, Ereshkigal, Oberon, Avicebron | clears (min 120.1%) |  |  |
| 21976 | 93030214/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 107.1%) |  | Archetype: EARTH np: held:gainNp |
| 26063 | 93030214/3 | Mélusine, Ereshkigal, Oberon | clears (min 111.2%) |  |  |
| 31233 | 93030214/3 | Cú Chulainn, Koyanskaya of Light, Oberon | clears (min 112.7%) |  |  |
| 33619 | 93030214/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 113.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 33624 | 93030214/3 | Archetype: EARTH, Abigail Williams (Summer), Oberon | clears (min 107.1%) |  | Archetype: EARTH np: held:gainNp |
| 44612 | 93030214/3 | Aesc the Rain Witch, Gilgamesh, Koyanskaya of Light, Nitocris, Miyu Edelfelt, Wolfgang Amadeus Mozart | wave 3: wave not cleared, 2.6% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 45615 | 93030214/3 | Koyanskaya of Dark, Paul Bunyan, Aesc the Rain Witch | clears (min 108.4%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 11803 | 93030213/3 | Sima Yi (Reines), Taisui Xingjun, Altria Caster | clears (min 104.9%) |  |  |
| 12655 | 93030213/3 | Habetrot, Altria Caster, Altria Caster | clears (min 110.8%) |  |  |
| 22011 | 93030213/3 | Oberon, Archetype: EARTH, Morgan | clears (min 115.9%) |  | Archetype: EARTH np: held:gainNp |
| 38170 | 93030213/3 | Tezcatlipoca, Taisui Xingjun, Tezcatlipoca | clears (min 103.8%) |  |  |
| 48191 | 93030213/3 | Taisui Xingjun, Gilgamesh, Tezcatlipoca | clears (min 103.5%) |  |  |
| 48192 | 93030213/3 | Cú Chulainn, Morgan, Oberon | wave 3: wave not cleared, 0.1% HP left |  |  |
| 87399 | 93030213/3 | Lord Logres, Oberon, Darius III | clears (min 100.3%) |  |  |
| 21989 | 93030209/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 119.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 87395 | 93030209/3 | Lord Logres, Oberon, Darius III | clears (min 100.7%) |  |  |
| 88106 | 93030209/3 | William Shakespeare, Solomon, Oberon | clears (min 100.2%) |  |  |
| 22008 | 93030211/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 127.8%) |  | Archetype: EARTH np: held:gainNp |
| 48186 | 93030211/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 107.4%) |  |  |
| 48187 | 93030211/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 23.4% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 86482 | 93030211/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.5%) |  |  |
| 87397 | 93030211/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.3%) |  |  |
| 21978 | 93030201/3 | Oberon, Archetype: EARTH, Altria Pendragon | clears (min 121.2%) |  | Archetype: EARTH np: held:gainNp |
| 46640 | 93030201/3 | Gilgamesh, Yamato Takeru, Altria Caster | clears (min 100.6%) |  |  |
| 86507 | 93030201/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 109.3%) |  |  |
| 87385 | 93030201/3 | Lord Logres, Oberon | clears (min 100.0%) |  |  |
| 88098 | 93030201/3 | William Shakespeare, Solomon, Oberon | clears (min 100.4%) |  |  |
| 21875 | 93030301/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 116.6%) |  | Archetype: EARTH np: held:gainNp |
| 48201 | 93030301/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.9%) |  |  |
| 50259 | 93030301/3 | Sei Shounagon, Kazuradrop, Kazuradrop | clears (min 100.2%) |  | Kazuradrop s1: holderTrait:cardResDown |
| 86513 | 93030301/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 100.9%) |  |  |
| 88110 | 93030301/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 21876 | 93030302/3 | Tezcatlipoca, Tezcatlipoca, Koyanskaya of Dark | clears (min 129.1%) |  |  |
| 48204 | 93030302/3 | Avicebron, Cú Chulainn, Ashiya Douman | wave 3: wave not cleared, 11.1% HP left |  |  |
| 48205 | 93030302/3 | Cú Chulainn, Koyanskaya of Light, Leonardo da Vinci (Ruler) | wave 3: wave not cleared, 0.0% HP left |  |  |
| 48206 | 93030302/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.4%) |  |  |
| 74173 | 93030302/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.8%) |  |  |
| 86514 | 93030302/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 100.7%) |  |  |
| 87467 | 93030302/3 | Lord Logres, Oberon, Jason | clears (min 102.0%) |  |  |
| 88112 | 93030302/3 | William Shakespeare, Solomon, Oberon | clears (min 100.1%) |  |  |
| 21982 | 93030203/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 128.8%) |  | Archetype: EARTH np: held:gainNp |
| 39045 | 93030203/3 | Tezcatlipoca, Lakshmi Bai, Tezcatlipoca | clears (min 113.9%) |  |  |
| 48156 | 93030203/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 48157 | 93030203/3 | Avicebron, Cú Chulainn, Ashiya Douman | wave 2: wave not cleared, 1.6% HP left |  |  |
| 48171 | 93030203/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 101.0%) |  |  |
| 86508 | 93030203/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 109.4%) |  |  |
| 87389 | 93030203/3 | Lord Logres, Oberon | clears (min 101.5%) |  |  |
| 88100 | 93030203/3 | William Shakespeare, Solomon, Oberon | clears (min 100.5%) |  |  |
| 21983 | 93030204/3 | Oberon, Archetype: EARTH, Altria Pendragon | clears (min 133.9%) |  | Archetype: EARTH np: held:gainNp |
| 39067 | 93030204/3 | Tezcatlipoca, Suzuka Gozen, Tezcatlipoca | clears (min 103.0%) |  |  |
| 46669 | 93030204/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 100.2%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48159 | 93030204/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.6%) |  |  |
| 80522 | 93030204/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 109.0%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 80523 | 93030204/3 | Xu Fu, Ibuki-Douji (Berserker), Altria Caster | clears (min 111.9%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 86509 | 93030204/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 110.4%) |  |  |
| 87390 | 93030204/3 | Lord Logres, Oberon | clears (min 100.6%) |  |  |
| 21984 | 93030205/3 | Oberon, Mélusine, Ereshkigal | clears (min 141.3%) |  |  |
| 48160 | 93030205/3 | Nitocris, Ashiya Douman, Avicebron | wave 3: wave not cleared, 8.9% HP left |  |  |
| 48161 | 93030205/3 | Cú Chulainn, Mélusine, Oberon | clears (min 100.1%) |  |  |
| 48169 | 93030205/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.5%) |  |  |
| 51133 | 93030205/3 | Avicebron, Ashiya Douman, Nitocris | wave 3: wave not cleared, 7.6% HP left |  |  |
| 54217 | 93030205/3 | Kijyo Koyo, Thomas Edison, Aesc the Rain Witch | clears (min 103.1%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 86510 | 93030205/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 110.6%) |  |  |
| 88102 | 93030205/3 | William Shakespeare, Solomon, Oberon | clears (min 101.4%) |  |  |
| 21987 | 93030207/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 107.9%) |  | Archetype: EARTH np: held:gainNp |
| 48165 | 93030207/3 | Nitocris, Cú Chulainn, Avicebron | clears (min 100.0%) |  |  |
| 48167 | 93030207/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.1%) |  |  |
| 87393 | 93030207/3 | Lord Logres, Oberon, Spartacus | clears (min 100.5%) |  |  |
| 21988 | 93030208/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 110.1%) |  | Archetype: EARTH np: held:gainNp |
| 32475 | 93030208/3 | Oberon, Cú Chulainn, Ibuki-Douji | clears (min 111.1%) |  |  |
| 32477 | 93030208/3 | Tezcatlipoca, Tezcatlipoca, Altria Pendragon | clears (min 111.9%) |  |  |
| 46674 | 93030208/3 | Yamato Takeru, Altria Caster, Xu Fu | clears (min 101.5%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 48173 | 93030208/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.4%) |  |  |
| 86512 | 93030208/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 111.3%) |  |  |
| 87394 | 93030208/3 | Lord Logres, Oberon, Jason | clears (min 100.6%) |  |  |
| 88104 | 93030208/3 | William Shakespeare, Solomon, Oberon | clears (min 101.2%) |  |  |
| 22007 | 93030210/3 | Oberon, Archetype: EARTH, Morgan | clears (min 104.3%) |  | Archetype: EARTH np: held:gainNp |
| 32478 | 93030210/3 | Aesc the Rain Witch, Sen-no-Rikyu, Oberon | clears (min 143.6%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 32479 | 93030210/3 | Cú Chulainn, Oberon, Larva/Tiamat | clears (min 108.0%) |  |  |
| 46295 | 93030210/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | clears (min 100.9%) |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 48182 | 93030210/3 | Cú Chulainn, Ashiya Douman, Oberon | wave 3: wave not cleared, 4.1% HP left |  |  |
| 48183 | 93030210/3 | Cú Chulainn, Koyanskaya of Light, Leonardo da Vinci (Ruler) | clears (min 101.6%) |  |  |
| 74170 | 93030210/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.4%) |  |  |
| 75808 | 93030210/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 119.3%) |  |  |
| 30822 | 93030311/3 | Paracelsus von Hohenheim, Ibuki-Douji (Berserker), Altria Caster | clears (min 106.3%) |  |  |
| 30823 | 93030311/3 | Scáthach-Skadi (Ruler), Suzuka Gozen (Vacay), Scáthach-Skadi (Ruler) | clears (min 102.8%) |  |  |
| 31022 | 93030311/3 | Archetype: EARTH, Morgan, Oberon | clears (min 102.6%) |  | Archetype: EARTH np: held:gainNp |
| 39931 | 93030311/3 | Gilgamesh, Tezcatlipoca, Tezcatlipoca | clears (min 102.4%) |  |  |
| 62447 | 93030311/3 | Tezcatlipoca, Sessyoin Kiara (Moon Cancer), Tezcatlipoca | wave 3: wave not cleared, 21.4% HP left |  | Sessyoin Kiara (Moon Cancer) s1: buff:skillRankUp |
| 21852 | 93030405/3 | Altria Caster, Mysterious Alter Ego Λ, Altria Caster | wave 3: f1 NP gauge below 100% |  | Mysterious Alter Ego Λ s3: func:gainNpFromTargets |
| 46320 | 93030405/3 | Tezcatlipoca, Oberon, Cait Cú MikoCer | clears (min 103.4%) |  | Cait Cú MikoCer passive: cond:npGainUp; Cait Cú MikoCer s1: func:extendBuffturn; Cait Cú MikoCer s3: held:npDmgUp held:gainNp |
| 48233 | 93030405/3 | Cú Chulainn, Koyanskaya of Light, Jinako Carigiri | clears (min 100.6%) |  |  |
| 48247 | 93030405/3 | Tezcatlipoca, Mysterious Idol X (Alter), Tezcatlipoca | clears (min 108.9%) |  |  |
| 48250 | 93030405/3 | Zhuge Liang (Lord El-Melloi II), Mélusine, Oberon | clears (min 104.1%) |  |  |
| 87483 | 93030405/3 | Lord Logres, Oberon, William Shakespeare | clears (min 101.5%) |  |  |
| 88121 | 93030405/3 | William Shakespeare, Solomon, Oberon | clears (min 102.2%) |  |  |
| 21883 | 93030306/3 | Tezcatlipoca, Tezcatlipoca, Gray | clears (min 113.4%) |  |  |
| 32485 | 93030306/3 | Taigong Wang, Tezcatlipoca, Oberon | clears (min 126.9%) |  |  |
| 32487 | 93030306/3 | Altria Caster, Tezcatlipoca, Paracelsus von Hohenheim | clears (min 117.3%) |  |  |
| 33553 | 93030306/3 | Larva/Tiamat, Tezcatlipoca, Gilgamesh, Helena Blavatsky | clears (min 102.0%) |  | Helena Blavatsky s2: rate:npDmgUp; Helena Blavatsky s2: held:npDmgUp |
| 33711 | 93030306/3 | Tezcatlipoca, Altria Caster, Pope Johanna | clears (min 100.0%) |  |  |
| 39068 | 93030306/3 | Okita Souji (Alter), Archetype: EARTH, Tezcatlipoca | clears (min 105.6%) |  |  |
| 44410 | 93030306/3 | Fuuma "Evil-wind" Kotarou, Tezcatlipoca, Tezcatlipoca | clears (min 104.4%) |  |  |
| 21879 | 93030307/3 | Tezcatlipoca, Tezcatlipoca, Arjuna (Alter) | clears (min 103.9%) |  |  |
| 47373 | 93030307/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 20.3% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87472 | 93030307/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.2%) |  |  |
| 88273 | 93030307/3 | Solomon, Oberon, Cú Chulainn | clears (min 101.7%) |  |  |
| 100439 | 93030307/3 | Lilith, Jade Rabbit, Urðr | wave 1: wave not cleared, 100.0% HP left |  | 玉兎 passive: cond:cardUp; 玉兎 s3: cond:atkUp cond:npDmgUp cond:ocUp cond:shortenSkill |
| 21885 | 93030309/3 | Oberon, Archetype: EARTH, Gray | clears (min 113.5%) |  |  |
| 65779 | 93030309/3 | Tezcatlipoca, Gilgamesh, Altria Caster | clears (min 100.1%) |  |  |
| 21858 | 93030409/3 | Tezcatlipoca, Tezcatlipoca, Morgan | clears (min 103.4%) |  |  |
| 48239 | 93030409/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 74178 | 93030409/3 | Cú Chulainn, Koyanskaya of Light, William Shakespeare | clears (min 100.5%) |  |  |
| 87488 | 93030409/3 | Lord Logres, Oberon, William Shakespeare | clears (min 100.3%) |  |  |
| 11248 | 93030410/3 | Habetrot, Morgan, Koyanskaya of Light, Sima Yi (Reines) | clears (min 104.7%) |  |  |
| 11318 | 93030410/3 | Mélusine, Morgan, Oberon | clears (min 103.9%) |  |  |
| 21859 | 93030410/3 | Oberon, Archetype: EARTH, Morgan | clears (min 106.9%) |  | Archetype: EARTH np: held:gainNp |
| 37115 | 93030410/3 | Sieg, Bedivere, Gilgamesh, Altria Caster | clears (min 106.1%) |  |  |
| 46769 | 93030410/3 | Alessandro di Cagliostro, Gilgamesh, Altria Caster | clears (min 100.6%) |  |  |
| 88124 | 93030410/3 | William Shakespeare, Solomon, Oberon | clears (min 100.2%) |  |  |
| 21849 | 93030402/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 102.6%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 33773 | 93030402/3 | Tezcatlipoca, Altria Pendragon (Lily), Tezcatlipoca | clears (min 110.2%) |  |  |
| 48223 | 93030402/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.0%) |  |  |
| 48225 | 93030402/3 | Tezcatlipoca, Altria Caster, Paracelsus von Hohenheim | clears (min 100.5%) |  |  |
| 86539 | 93030402/3 | Cú Chulainn, Typhon Ephemeros, Oberon | clears (min 109.6%) |  |  |
| 87479 | 93030402/3 | Lord Logres, Oberon | clears (min 100.8%) |  |  |
| 88119 | 93030402/3 | William Shakespeare, Solomon, Oberon | clears (min 101.7%) |  |  |
| 21850 | 93030403/3 | Oberon, Archetype: EARTH, Koyanskaya of Dark | clears (min 110.1%) |  | Archetype: EARTH np: held:gainNp |
| 48226 | 93030403/3 | Cú Chulainn, Ashiya Douman, Oberon | clears (min 100.1%) |  |  |
| 48227 | 93030403/3 | Cú Chulainn, Aesc the Rain Witch, Oberon | wave 3: wave not cleared, 23.3% HP left |  | Aesc the Rain Witch s2: cond:atkUp cond:gainStar |
| 87481 | 93030403/3 | Cú Chulainn, Oberon, Lord Logres | wave 3: wave not cleared, 0.0% HP left |  |  |
| 88274 | 93030403/3 | Solomon, Oberon, Cú Chulainn | clears (min 100.6%) |  |  |
| 113146 | 93030403/3 | Lord Logres, Larva/Tiamat, Oberon | clears (min 100.2%) |  |  |
| 21851 | 93030404/3 | Tezcatlipoca, Tezcatlipoca, Gilgamesh | clears (min 147.9%) |  |  |
| 48229 | 93030404/3 | Morgan, Habetrot, Oberon | clears (min 100.5%) |  |  |
| 87482 | 93030404/3 | Lord Logres, Oberon, Spartacus | clears (min 100.2%) |  |  |
| 88120 | 93030404/3 | William Shakespeare, Solomon, Oberon | clears (min 100.4%) |  |  |
| 97953 | 93030404/3 | Zhuge Liang (Lord El-Melloi II), U-Olga Marie, Koyanskaya of Light | clears (min 102.4%) |  |  |
| 21853 | 93030406/3 | Altria Caster, Ibuki-Douji (Berserker), Xu Fu | clears (min 127.3%) |  | Xu Fu s3: held:npDmgUp held:gainNp |
| 47579 | 93030406/3 | Gilgamesh, Ibuki-Douji (Berserker), Altria Caster | clears (min 100.4%) |  |  |
| 48234 | 93030406/3 | Cú Chulainn, Kukulcan, Oberon | clears (min 100.3%) |  |  |
| 48235 | 93030406/3 | Oberon, Tezcatlipoca, Arjuna (Alter) | clears (min 101.8%) |  |  |
| 87484 | 93030406/3 | Lord Logres, Oberon, Darius III | clears (min 100.3%) |  |  |
| 21855 | 93030407/3 | Oberon, Archetype: EARTH, Mélusine | clears (min 107.7%) |  | Archetype: EARTH np: held:gainNp |
| 48236 | 93030407/3 | Mélusine, Archetype: EARTH, Oberon | wave 3: wave not cleared, 0.0% HP left |  | Archetype: EARTH np: held:gainNp |
| 87485 | 93030407/3 | Lord Logres, Oberon, Darius III | clears (min 100.0%) |  |  |
| 88122 | 93030407/3 | William Shakespeare, Solomon, Oberon | clears (min 100.3%) |  |  |
