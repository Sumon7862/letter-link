/**
 * Letter Link level library: 150 curated / generated levels + bonus dictionary.
 */
(function () {
    const WORLD_NAMES = ['Forest','Beach','Desert','Snow','City','Space','Meadow','Garden','Mountain','Lake','Jungle','Cave','Volcano','Ocean','Arctic'];
    const WORLD_FALLBACKS = [
        ['#8fcf91','#d7edb0','#f7e9b5'], ['#63c9d5','#d8f3e8','#f8dfa9'], ['#f0a65a','#f8d28b','#df8769'],
        ['#a8dff0','#edfaff','#d9eef3'], ['#8299d4','#dce5f8','#f4c6a2'], ['#28265c','#6057a0','#181d43'],
        ['#9bc653','#e5ed9a','#f9e9a8'], ['#68b97d','#e9b8c8','#f6e5bd'], ['#7296a9','#dce8ed','#b4c1c9'],
        ['#69bcc0','#c9ece1','#e8edc4'], ['#237b58','#6bbf77','#d8d887'], ['#443c75','#7e72a9','#28395b'],
        ['#8c4d49','#e2703d','#f4a34c'], ['#124a82','#257eb1','#53bad0'], ['#a9d9e8','#eef8fb','#d3e7ec']
    ];
    const WORLD_ACCENTS = ['#4CAF50','#24A6A6','#D98935','#63B9D0','#6275C8','#9164CE','#82B542','#D65E9B','#657F91','#278E9B','#2C9864','#7960AC','#D84D37','#2876BC','#64A5C6'];
    const WORLD_ASSETS = {
        Forest:'forest_background',Beach:'beach_background',Desert:'desert_background',Snow:'snow_background',
        City:'city_background',Space:'space_background',Meadow:'meadow_background',Garden:'garden_background',
        Mountain:'mountain_background',Lake:'lake_background',Jungle:'jungle_background',Cave:'cave_background',
        Volcano:'volcano_background',Ocean:'ocean_background',Arctic:'arctic_background',CanyonBackground:'canyon_background'
    };

    const LEVEL_PROFILES = {
        easy: [
            {letters:'ATER',full:'RATE',words:'AT ATE EAT TEA RATE TEAR'},
            {letters:'ATE',full:'ATE',words:'AT ATE EAT TEA'},
            {letters:'CAT',full:'CAT',words:'AT ACT CAT'},
            {letters:'PAN',full:'PAN',words:'AN PAN NAP'},
            {letters:'RAT',full:'RAT',words:'AT ART RAT TAR'},
            {letters:'EAR',full:'EAR',words:'ARE EAR ERA'},
            {letters:'TOP',full:'TOP',words:'OPT POT TOP'},
            {letters:'DOG',full:'DOG',words:'DO DOG GOD'},
            {letters:'PEAR',full:'PEAR',words:'APE ARE EAR ERA PEA PEAR PARE REAP'},
            {letters:'MATE',full:'MATE',words:'EAT MAT MET TEA MATE MEAT TEAM TAME'},
            {letters:'CARE',full:'CARE',words:'ACE ARC ARE CAR CARE RACE ACRE'},
            {letters:'STAR',full:'STAR',words:'ART RAT TAR STAR TARS RATS'},
            {letters:'NOTE',full:'NOTE',words:'NOT ONE TEN TON TOE NOTE TONE'},
            {letters:'LATE',full:'LATE',words:'ALE ATE EAT TEA LATE TALE TEAL'},
            {letters:'FARE',full:'FARE',words:'ARE EAR ERA FAR FARE FEAR'},
            {letters:'SEAT',full:'SEAT',words:'ATE EAT SEA TEA EAST EATS SEAT'},
            {letters:'BIRD',full:'BIRD',words:'BID RIB RID BIRD'},
            {letters:'LAMP',full:'LAMP',words:'AMP LAP MAP PAL LAMP PALM'},
            {letters:'COAT',full:'COAT',words:'ACT CAT COT OAT TACO COAT'},
            {letters:'RICE',full:'RICE',words:'ICE IRE RICE'}
        ],
        five: [
            {letters:'STARE',full:'STARE',words:'ART ARE EAR RAT TAR STAR RATE TEAR TARE SEAT EAST EATS TEAS REST STARE RATES TEARS TARES'},
            {letters:'PLANT',full:'PLANT',words:'ANT TAN PAN NAP PAT TAP APT LAP PAL PLAN PANT PLANT'},
            {letters:'HEART',full:'HEART',words:'EAR ARE ART RAT TAR HAT HER THE HEAR HARE HEAT HATE TEAR RATE HEART EARTH'},
            {letters:'CRANE',full:'CRANE',words:'ARC CAR CAN RAN ACE RACE CARE ACRE NEAR EARN CRANE'},
            {letters:'BOUND',full:'BOUND',words:'BUN BUD DUB NOD DON DUN DUO BOND UNDO BOUND'},
            {letters:'CHAIR',full:'CHAIR',words:'AIR ARC CAR HAIR CHAR ARCH RICH CHAIR'},
            {letters:'SHEAR',full:'SHEAR',words:'SHE HER EAR ARE SEA ASH RASH HEAR HARE SHARE SHEAR HEARS HARES'},
            {letters:'GRAIN',full:'GRAIN',words:'RAG RAN NAG AIR RIG RING GRIN RANG GAIN RAIN GRAIN'},
            {letters:'LEMON',full:'LEMON',words:'ONE MEN ELM MOLE LONE OMEN NOEL LEMON'},
            {letters:'SCARE',full:'SCARE',words:'ARE ARC CAR SEA ACE EAR ERA SCAR CARE RACE ACRE CASE SCARE'}
        ],
        six: [
            {letters:'PLANET',full:'PLANET',words:'ANT TAN PAN PEN NET TEN LENT LEAN LANE NEAT PANT PLANE PANEL PLANT PLANET'},
            {letters:'STREAM',full:'STREAM',words:'ART EAR EAT SEA SET MAT MET ARM RAM RATE TEAR STAR TAME TEAM MATE STEAM SMART STREAM MASTER'},
            {letters:'ORANGE',full:'ORANGE',words:'AGE ARE EAR ERA RAN RAG ONE ORE RAGE GEAR NEAR EARN GONE OGRE GROAN ORGAN RANGE ANGER ORANGE'},
            {letters:'MARKET',full:'MARKET',words:'ARM ART RAT TEA EAT MAT MET RAKE TAKE TEAM TAME MAKE TAKER MAKER MARKET'},
            {letters:'SILVER',full:'SILVER',words:'SIR LIE VIE RISE LIVE VILE EVIL RILE SIRE LIVER SILVER LIES RILES'},
            {letters:'POCKET',full:'POCKET',words:'PET POT TOP COT COP OPT TOE POKE POET COPE COKE POCKET'},
            {letters:'GARDEN',full:'GARDEN',words:'AND RAN RAG AGE ARE END DEN DARE DEAR READ GRADE DANGER GARDEN'},
            {letters:'CANDLE',full:'CANDLE',words:'CAN DEN AND ACE ALE LAD END LEND LACE LAND DEAL LEAD DANCE CLEAN CANDLE'},
            {letters:'MOTHER',full:'MOTHER',words:'THE HER HOT MET HEM HOME MOTH THEM MOTHER'},
            {letters:'CASTLE',full:'CASTLE',words:'ACT CAT SEA SET LET ALE LAST LATE EAST SEAT TALE SALE CAST CASE CLEAT SCALE CASTLE'}
        ],
        seven: [
            {letters:'RAINBOW',full:'RAINBOW',words:'AIR RAN BAR BAN BIN BOW BOA WAR RAIN IRON WORN BORN WARN BROW BRAWN BRAIN ROBIN BROWN RAINBOW'},
            {letters:'PAINTER',full:'PAINTER',words:'PAIN PAIR PANE PANT PART PEAR PERT RANT RENT TAPE TIRE TIER TRAIN PAINT PARENT PAINTER REPAINT PERTAIN RETAIN RETINA PIRATE'},
            {letters:'SEATING',full:'SEATING',words:'AGE ANT TAN SAT SEA EAT TEA TEN NET NAG GIN TAG GATE GAIN SING SIGN STAG GIANT STAIN STAGE EATING SEATING'},
            {letters:'CLARITY',full:'CLARITY',words:'ART AIR CAT CAR ACT ARC LAY RAY TRY CITY TAIL TRAY TRIAL TRAIL RAIL LAIR LIAR CLAY CLARITY'},
            {letters:'TEACHER',full:'TEACHER',words:'EAR ARE ERA HER THE TEA EAT ACE CAR CAT ARC HAT HEART EARTH CHEAT TEACH THERE THREE TRACE CRATE CATER REACT CREATE TEACHER'},
            {letters:'CARTOON',full:'CARTOON',words:'ART TAR RAT CAT CAR ARC NOT TON COT RAN ANT CART COAT TACO TORN CORN CARTON CANTOR CARTOON'},
            {letters:'HARVEST',full:'HARVEST',words:'STAR REST EAST SAVE HAVE HEAT HATE SEAT VASE HARE HEAR RASH HAT TEA THE SHARE SHAVE HEART HARVEST'},
            {letters:'FARMING',full:'FARMING',words:'FARM RAIN MAIN GRIM GRAM RING GRIN GAIN FAIR FIRM MARGIN RIM RAG RAN FARMING'},
            {letters:'GARDENS',full:'GARDENS',words:'AND RAN RAG AGE ARE END DEN DARE DEAR READ GRADE DANGER RANGES RAGED GARDEN GARDENS'},
            {letters:'TROPICS',full:'TROPICS',words:'TOP COP COT OPT POT RIP SIP SIT STRIP SCRIPT TOPS CROP TROPIC TOPIC TROPICS'}
        ],
        final: [
            {letters:'STARFISH',full:'STARFISH',words:'AIR ART FAR FAT FIT HIS HIT SAT SIR SIT STAR FISH THIS FAST FAIR HAIR HATS RATS ARTS SHIRT FIRST STAIR SHAFT HAIRS FAIRS STARFISH'},
            {letters:'NOTEBOOK',full:'NOTEBOOK',words:'BET BOT BOOK BOOT BONE KNOT NOTE TONE TOKEN TOOK NOOK NOB TOE ONE NOT TEN NET BENT NOTEBOOK'},
            {letters:'SEASHELL',full:'SEASHELL',words:'ASH SEA SHE SEE HAS EASE ELSE LEAS SALE SEAL SEAS HEAL HEALS SEALS SHELL SHALL LEASE SELLS LEASH SEASHELL'},
            {letters:'PAINTING',full:'PAINTING',words:'ANT APT GAP GIN NAP NAG PAN PAT PIN PIT TAG TAN TAP TIN TIP TANG PAIN PAINT PING GAIN GIANT TAPING PAGING PAINTING'},
            {letters:'SUNLIGHT',full:'SUNLIGHT',words:'GUN GUT HUG HUT LUG LIT NIL NUT SIN SIT SUN TIN TUG UNIT LUNG GUSH SHUT SING SIGN SLUNG NIGHT THING LIGHT STING SUNLIGHT'},
            {letters:'CAMPFIRE',full:'CAMPFIRE',words:'ACE AIR AMP ARM CAM CAP CAR EAR ERA FAR FIR ICE IRE MAP MAR PAC RACE PAIR RIPE PRIME CRIME PRICE FRAME CREAM CAMP FIRE CAMPFIRE'},
            {letters:'DISTANCE',full:'DISTANCE',words:'ACT AND ANT ATE CAN CAT DEN DICE DINE DATE EAST EATS NEST NICE SAND SEAT SENT STAND STAIN SAINT ASIDE DANCE DISTANCE'},
            {letters:'PAINTER',full:'PAINTER',words:'PAIN PAIR PANE PANT PART PEAR PERT RANT RENT TAPE TIRE TIER TRAIN PAINT PARENT PAINTER REPAINT PERTAIN RETAIN RETINA PIRATE'}
        ]
    };

    function canSpellWithWheel(word, letters) {
        const counts = Object.create(null);
        for (const ch of letters) counts[ch] = (counts[ch] || 0) + 1;
        for (const ch of word) {
            if (!counts[ch]) return false;
            counts[ch]--;
        }
        return true;
    }

    const CORE_SHORT_WORDS = (`
        AB AD AM AN AS AT AW AX AY BE BY DO GO HE HI IF IN IS IT ME MY NO OF OH OK ON OR OW OX SO TO UP US WE
        ACE ACT ADD AGE AGO AID AIR ALE ALL AND ANT ANY APE ARC ARE ARM ART ASH ASK ATE AWE BAD BAG BAN BAR BAT
        BAY BED BEE BEG BET BID BIG BIN BIT BOG BOX BOY BRA BUD BUG BUS BUT BUY CAB CAN CAP CAR CAT COD COG COP
        COT COW CUB CUE CUP CUR CUT DAB DAD DAM DAY DEN DEW DID DIE DIG DIM DIN DIP DOE DOG DOT DRY DUB DUE
        DUO EAR EAT EBB EGO ELM END ERA EVE FAN FAR FAT FED FEE FEW FIG FIN FIR FIT FIX FLY FOE FOG FOR FOX FRY
        FUN FUR GAP GAS GEL GEM GET GIG GIN GOD GOT GUM GUN GUY HAD HAM HAS HAT HAY HEM HER HID HIM HIP HIS HIT
        HOB HOG HOT HUE HUG HUM HUT ICE ICK ILL INK INN ION IRE JAB JAM JAR JAW JAY JET JIG JOB JOG JOY JUG
        KEY KID KIN KIT LAB LAD LAG LAP LAW LAY LED LEG LET LID LIE LIP LIT LOG LOT LOW MAD MAN MAP MAR MAT MAY
        MEN MET MID MIX MOB MOM MOP MUD MUG NAG NAP NET NEW NIL NIP NOD NOR NOT NOW NUT OAK OAR OAT ODD ODE
        OIL OLD ONE OPT ORE OUR OUT OWE OWL OWN PAD PAL PAN PAR PAT PAW PAY PEA PEE PEG PEN PET PIE PIG PIN PIT
        POD POP POT PRO PUB PUG PUN PUP PUT RAG RAN RAP RAT RAW RAY RED RIB RID RIG RIP ROB ROD ROT ROW RUB RUE
        RUG RUM RUN SAD SAG SAT SAW SAY SEA SEE SET SEW SHE SHY SIP SIR SIT SIX SKY SOB SON SOP SOW SPA SPY SUB
        SUE SUM SUN TAB TAG TAN TAP TAR TEA TEE TEN THE TIE TIN TIP TOE TON TOO TOP TOW TOY TRY TUB TUG TWO USE
        VAN VAT VET VIA VIE VOW WAD WAG WAR WAS WAY WEB WED WET WHO WHY WIN WIT WON WOO YES YET YOU ZAP ZEN ZIP
    `).trim().toUpperCase().split(/\s+/);

    const COMMON_LONG_WORDS = (`
        ABLE ACHE ACID ACRE ACTS ADAPT ADMIT ADOPT AFTER AGENT AGREE AHEAD ALARM ALBUM ALERT ALIKE ALLOW ALONE
        ALONG ALTER ANGEL ANGLE ANGER APPLE APRIL AREA ARISE ARMOR ARRAY ASIDE ASSET AUDIO AUNTY AVOID AWARD
        BADGE BAKER BALANCE BALER BALLET BANANA BANKS BARE BEARD BEARS BEAST BEATS BECAME BEGAN BEGIN BEING
        BELT BERRY BIBLE BIKER BIRCH BIRTH BLACK BLADE BLAME BLAND BLANK BLAST BLAZE BLEAT BLEND BLESS BLIMP
        BLIND BLINK BLOCK BLOOD BLOOM BLOWN BLUES BLUNT BOARD BOAST BONUS BOOKS BOOST BOOTS BOUND BOWEL BRAIN
        BRAKE BRAND BRAVE BREAD BREAK BREED BRICK BRIDE BRING BROAD BROKE BROOK BROOM BROWN BRUSH BUNCH BUNNY
        BURST CABLE CADET CAGES CAKES CALM CAMERA CAMP CANAL CANDY CARDS CARE CARES CARGO CARRY CARTON CASES
        CATCH CAUSE CAVES CEDAR CHAIN CHAINS CHAIR CHALK CHARM CHART CHASE CHEAP CHEAT CHECK CHEER CHESS CHEST
        CHIEF CHILD CHILI CHIME CHINA CHIPS CHOIR CHOKE CHOPS CHOSE CHUNK CIDER CIGAR CIRCLE CITIES CLAIM CLAMP
        CLAMS CLASH CLASS CLEAN CLEAR CLERK CLICK CLIFF CLIMB CLING CLOCK CLOSE CLOTH CLOUD CLOVER COACH COAST
        COATS COBRA COINS COLOR COMET COMIC COMMA COMFY COMING COOK COOKS COOL COPPER CORAL CORK CORNER COSTUME
        COTTON COUCH COULD COUNT COURT COVER CRAFT CRANE CRANK CRASH CRAZY CREAM CREEK CREST CRIME CRISP CROPS
        CROSS CROWD CROWN CRUMB CRUSH CUBIC CURVE CYCLE DAILY DAIRY DANCE DANDY DARES DARK DATA DATES DAUNT
        DEAL DEALS DEAR DEARS DEATH DEBIT DEBUT DECOR DEEDS DEFER DELAY DELTA DENSE DEPTH DERBY DETAIL DIARY
        DICE DICES DIGIT DINER DINNER DIRTY DISHES DIVER DOING DONOR DOORS DOUBT DOUGH DRAFT DRAMA DRANK DRAW
        DRAWER DREAM DREAMS DRESS DRIED DRIFT DRINK DRIVE DROPS DRUMS DURING EAGER EARLY EARTH EASE EASEL EATEN
        EATER EAVES EIGHT ELDER ELECT ELEMENT ELSE EMAIL EMBER EMPTY ENACT ENJOY ENTER ENTRY EQUAL ERROR ESCAPE
        ESSAY EVENT EXACT EXAMS EXCEL EXERT EXIST EXTRA FABLE FACES FACTS FAINT FAITH FALSE FANCY FARCE FARM
        FARMER FATAL FATHER FAVOR FEAST FEATS FENCE FEVER FIBER FIELD FIERY FIFTH FIGHT FILED FILES FINAL FIND
        FINED FINER FIRST FIXED FLAME FLANK FLARE FLASH FLEET FLESH FLIES FLING FLOAT FLOOD FLOOR FLOUR FLOWER
        FLUID FLUTE FOCUS FORCE FOREST FORGE FORMS FORTE FORTY FORUM FOUND FRAME FRESH FRIED FRONT FROST FRUIT
        FULLY FUNNY GAMES GARDEN GASES GATES GEAR GEESE GHOST GIANT GIFT GIGGLE GIVEN GLASS GLEAM GLIDE GLOBE
        GLORY GLOVE GOING GOLDEN GOODS GRADE GRAIN GRAND GRAPE GRASP GRASS GREAT GREEN GREET GRIEF GRILL GRIND
        GROAN GROUP GROWN GUARD GUESS GUIDE GUILD GUILT HABIT HANDS HANDY HAPPY HARDY HARE HARES HARMONY HASTE
        HATCH HATER HAZEL HEART HEARD HEARS HEAVY HEDGE HELLO HELPED HERBS HIDDEN HIKER HILLS HINGE HOBBY HOLD
        HOLES HOMES HONEST HONEY HOODS HOOKS HOPE HOSES HOTEL HOURS HOUSE HUMAN HUNGER HUNTER HURRY IDEAL IMAGE
        IMPLY INBOX INDEX INERT INNER INPUT IRATE ISLAND ISSUE ITEMS IVORY JELLY JERKY JOKER JOURNEY JUDGE JUICE
        JUICY KEEPS KETTLE KIDNEY KINDLE KINDLY KITTEN KNIFE KNOCK KNOWN LABEL LABOR LACK LACES LATER LATTE
        LAUGH LAYER LEARN LEASE LEAST LEAVE LEDGE LEGAL LEMON LEMONS LENDER LENGTH LETTER LEVEL LIGHT LIGHTS
        LIMIT LINED LINES LIONS LISTEN LITER LITTLE LIVER LIVES LIVED LOVER LOWER LUCKY LUNCH LUNAR LUNGE LYRIC
        MAGIC MAJOR MAKER MAKES MAPLE MARCH MARBLE MARGIN MARKET MASON MASTER MATCH MATERIAL MATTER MAYOR MEALS
        MEANT MEATS MEDAL MELON MELTS MEMORY MEND MERRY METAL METER MIGHT MILER MILES MINER MINOR MINUS MIRROR
        MODEL MODES MOIST MONEY MONKEY MONTH MOONS MORNING MOTHER MOTEL MOUNT MOUSE MOVED MOVIE MUSIC NAMES NARROW
        NATION NATIVE NATURE NEARS NEAT NEEDLE NERVE NEVER NEWER NICER NIGHT NIGHTS NINTH NOBLE NOISE NORTH NOTED
        NOTES NOVEL NURSE OCEAN OFFER OFTEN OLDER OLIVE ONION OPERA ORDER ORGAN ORIGIN ORNATE OTHER OUNCE OUTER
        OWNER OXIDE OZONE PAINT PAINTER PAIR PAIRS PALACE PANEL PANELS PAPER PARENT PARKS PARTNER PARTY PASTEL
        PASTRY PATCH PATHS PATTERN PAUSE PEACE PEACH PEARL PEARS PEDAL PENCIL PEOPLE PERCH PETAL PHOTO PIANO
        PICKLE PICTURE PIECES PILOT PINCH PINKY PIPER PIRATE PLACE PLAIN PLANE PLANET PLANT PLATE PLAYED PLEASE
        PLEATS PLENTY PLUCK POCKET POETRY POINT POISON POLAR POLICE POLITE POND POOLS POPULAR PORTS POSTER POTATO
        POTTER POWDER POWER PRAYER PREACH PRECIOUS PRESENT PRETTY PRICE PRIDE PRIME PRINT PRISON PRIZE PROOF PROPER
        PROUD PROVE PUBLIC PURPLE PURSUE PUZZLE QUARTER QUEEN QUICK QUIET QUITE QUOTED RABBIT RACE RACES RACKS
        RADIO RAISE RAISIN RAINBOW RAINS RAISED RANGE RANGES RAPID RARE RATES RATIO REACH READER READING
        READY REALM REASON REBEL RECIPE RECORD REDUCE REFINE RELATE RELIEF REMAIN REMOTE RENDER REPAIR REPEAT
        REPLAY REPORT RESCUE RESET RESIDE RESIST RESORT RESULT RETAIN RETURN REVEAL RHYME RIBBON RIDER RIDGE RIGHT
        RINGS RIVER ROAST ROBOT ROCKS ROCKET RODEO ROGUE ROMAN ROOTS ROSES ROUND ROUTE ROYAL RUBBER RULER RUMOR
        RUSHED SACRED SAFELY SAFETY SAILOR SALAD SALES SALMON SAMPLE SANDY SATIN SAVING SCALE SCARED SCARF SCARY
        SCENE SCENT SCHOOL SCIENCE SCORES SCREEN SCRIPT SEAFOOD SEARCH SEASON SECRET SECURE SEEING SELECT SENSE
        SENT SENTENCE SERIES SERVE SETTLE SEVEN SEWING SHADOW SHADE SHAKE SHARES SHARK SHARP SHEARS SHELTER SHIELD
        SHINE SHINER SHIRTS SHIVER SHORES SHORT SHOUT SHOWER SHRIMP SIGNAL SILENT SILENCE SILVER SIMPLE SIMPLY
        SINGER SINGLE SISTER SKATES SKETCH SKILLED SKILLS SKINNY SKIRTS SLATE SLEEP SLEPT SLICE SLIDE SLIGHT SLIME
        SLOPE SLOWER SMART SMARTER SMILE SMILES SMOKE SNAKE SNEAK SNOOP SNORE SNOWY SOCIAL SOFTEN SOLAR SOLID
        SOLVE SONGS SOONER SOUNDS SOURCE SOUTH SPARE SPEAK SPEAR SPECIAL SPEED SPELL SPEND SPENT SPICE SPIDER
        SPIN SPINE SPIRIT SPOKEN SPOONS SPORT SPOT SPRAY SPREAD SPRING SQUARE SQUEAK STABLE STAGE STAIN STAIR
        STAKE STALE STAMP STAND STARE START STARVE STATE STEAK STEAL STEAM STEEL STEEP STEER STICKS STIFF STILL
        STING STINK STONE STORED STOREY STORM STORY STRAND STRANGE STRAW STREAM STREET STRESS STRIKE STRING STRIPE
        STRIVE STRONG STUDIO STUFF STUMPS SUGAR SUITED SUITS SUMMER SUNSET SUPPER SURELY SURFER SURGERY SURPRISE
        SWEET SWIFT SWING SWITCH TABLE TABLES TACKLE TAKERS TAKING TALENT TANGLE TARGET TASTE TASTY TEACHER TEAMS
        TEMPLE TENANT TENDER TENNIS TERROR THANK THANKS THEATER THEMES THINGS THINK THIRD THIRST THIRTY THORNS
        THRONE THUNDER TICKET TIDIED TIDYING TIMBER TIMING TINSEL TISSUE TITLE TOAST TOGETHER TOKEN TOMATO TONGUE
        TOPICS TORCHES TOWARD TRACED TRACKS TRAFFIC TRAIL TRAIN TRAINS TRAVEL TREAT TREND TRIAL TRICK TRIED TRIPLE
        TROPHY TROPICS TROUBLE TRUCKS TULIPS TUMBLE TUNNEL TURTLE TWELVE TWENTY TWICE TWILIGHT TWINS TYPING UMBRELLA
        UNFAIR UNFOLD UNIQUE UNITED UNLESS UNTIL UNUSED UPWARD URGENT USEFUL VACANT VALLEY VALUE VANISH VARIED
        VELVET VERBAL VERIFY VESSEL VICTORY VIEWED VILLAGE VIOLET VIRTUE VISITS VISUAL VOYAGE WAFFLE WALLET WANTED
        WARMER WASHED WASHER WATERS WEALTH WEAPON WEATHER WEDDING WELCOME WESTERN WHEELS WHISPER WHOLE WIDGET WINDOW
        WINTER WISDOM WISHES WITHIN WIZARD WONDER WOODEN WORKED WORKER WORLD WORRIED WORSHIP WORTHY WRAPPED WRITER
        YELLOW YONDER ZODIAC
    `).trim().toUpperCase().split(/\s+/).filter(w => /^[A-Z]+$/.test(w));

    const LEVEL_ONE_TO_TEN = [
        {letters:['A','T','C'], words:['CAT','ACT','AT']},
        {letters:['O','G','D'], words:['DOG','GOD','GO','DO']},
        {letters:['A','T','E'], words:['EAT','TEA','ATE','AT']},
        {letters:['A','R','T','E'], words:['RATE','TEAR','ART','RAT','EAT','TEA']},
        {letters:['S','T','O','P'], words:['STOP','POTS','SPOT','TOP','POT','OPT']},
        {letters:['L','A','K','E'], words:['LAKE','LEAK','KALE','ALE']},
        {letters:['H','O','R','S','E'], words:['HORSE','SHORE','HOSE','HERO','ROSE','SHOE','ORE']},
        {letters:['P','L','A','N','E','T'], words:['PLANET','PLANE','PLANT','PLATE','LEAN','TAPE','PAN','ANT','NET']},
        {letters:['G','A','R','D','E','N'], words:['GARDEN','DANGER','RANGE','GRAND','DEAR','NEAR','AGE','RED']},
        {letters:['S','T','R','E','A','M'], words:['STREAM','MASTER','STEAM','SMART','TEAMS','MEAT','STAR','ARM','SEA']}
    ];

    const BASE_CANDIDATES = (`
        CARES STONE EARTH TRAIN TABLE PLANE HOUSE GRAPE SMILE BREAD POINT CLOUD NIGHT ROAST LEMON FIELD WATCH DREAM SHIRT PHONE HEART WATER LIGHT
        MARKET CASTLE SILENT RESCUE ORANGE CANDLE POCKET MOTHER POETRY FAMILY WINTER SILVER FATHER SINGER THRONE BOTTLE NUMBER BRIGHT PARENT POWDER BASKET SADDLE MASTER THINGS PASTEL DREAMS GUITAR POISON SCHOOL CIRCLE RIBBON COPPER ROCKET FINGER RIDDLE CAMERA ORCHID TURTLE GOLDEN SCARED SPREAD FROZEN ACTIVE TRAVEL BRIDGE PENCIL TANGLE SQUARE MARBLE MINGLE GROWTH SPIRIT PEOPLE PURPLE LITTLE BETTER MONSTER TRAFFIC CENTRAL SPECIAL CAPTAIN TROPIC BANANA CREAMY
        RAINBOW PAINTER SEATING CLARITY TEACHER CARTOON HARVEST FARMING GARDENS TROPICS STATION ANOTHER FRIENDS PRESENT READING CREATED PARTNER STARTED SILENCE ANIMALS PICTURE THUNDER MORNING EVENING COUNTRY MESSAGE KITCHEN FLOWERS JOURNEY VILLAGE WEATHER DOLPHIN LIBRARY RABBITS KITTENS ACTRESS CHARGED LEARNER OUTSIDE HARMONY FREEDOM BLOSSOM FARMERS HOLIDAY ANCIENT FANTASY COSTUME STRETCH PLASTIC DRAWING HEARING SEAFOOD MAILBOX WATCHER CUSHION ENGLISH KINDRED MYSTERY NOTABLE
        WRITING SPEAKS ROASTER TRIANGLE SEASONS RAINERS GROCERY CLOTHES SUNRISE SUNBEAM PRINTER PAINTERS CARPETS RUNNERS CRYSTAL DIAMOND SAILING SAILORS TEAPOTS GROCERS PARENTS BARGAIN SUNDAYS CARRIED STARTER RETAINS RETINAS CERTAIN CERTIFY
        BIRTHDAY AIRPLANE BASEBALL BEDROOM BELIEVE BROTHER BUILDING CAUTION CELEBRATE CHICKEN CHOICES COMPASS CONCERT DANCING DELIGHT DYNAMIC EASTERN EDUCATE EXPLORE FISHING FLIGHTS GATEWAY GIGGLES GLANCED GLOWING GRADERS GRANITE GREATEST GROCERY HEALING HEALTHY HEARING HIGHEST HORIZON IMAGINE INCREASE INSIDER INVITED JOINING JUSTICE KITTENS LARGEST LEARNING LENDERS LENDING LIFETIME LONGEST LOVABLE LUGGAGE MANAGER MANTLES MEANING MEASURE MESSAGES MIDNIGHT MILLION MISTAKE MOUNTAIN MUSICAL NATURAL NEAREST NETWORK NOTHING NURSERY PAINTERS PANTHER PASSION PATIENT PEANUTS PERFECT PIGEONS PLEASANT POCKETS POPCORN POSTCARD PUMPKIN RAINBOWS READING REMAINS REMOVED RIDDLES RINGTONE ROCKETS SANDALS SAWDUST SCARLET SHARING SHELTER SHINGLE SHOOTER SHOPPER SINGERS SKATING SLENDER SLOWEST SMILING SMOTHER SNOWMAN SPARKLE SPEAKER SPOTTED STATION STREET SUNLIGHT SUPPORT SURFACE TEACHES TENSION TROPICAL TURNING UNIFORM UNKNOWN VENTURE VICTORY WALNUTS WARMING WHISPER WILDEST
    `).trim().toUpperCase().split(/\s+/).filter(w => /^[A-Z]+$/.test(w));

    const CURATED_WORD_BANK = new Set([...CORE_SHORT_WORDS, ...COMMON_LONG_WORDS, ...BASE_CANDIDATES]);
    LEVEL_PROFILES.easy
        .concat(LEVEL_PROFILES.five, LEVEL_PROFILES.six, LEVEL_PROFILES.seven, LEVEL_PROFILES.final)
        .forEach(p => CURATED_WORD_BANK.add(p.full.toUpperCase()));

    const letterSignature = letters => letters.slice().sort().join('');
    const LEVELS = LEVEL_ONE_TO_TEN.map(level => ({
        letters: level.letters.slice(),
        words: level.words.slice(),
        tier: 'tutorial'
    }));
    const usedLetterSets = new Set(LEVELS.map(level => letterSignature(level.letters)));

    function shuffledWheel(base, seed) {
        const result = base.split('');
        const offset = 1 + (seed % Math.max(1, result.length - 1));
        const rotated = result.slice(offset).concat(result.slice(0, offset));
        if (rotated.join('') !== base) return rotated;
        const reversed = result.slice().reverse();
        if (reversed.join('') !== base) return reversed;
        for (let i = 0; i < result.length; i++) {
            const j = (i * 3 + seed + 1) % result.length;
            [result[i], result[j]] = [result[j], result[i]];
            if (result.join('') !== base) return result;
        }
        return result;
    }

    function generateTierLevels(firstLevel, lastLevel, tier, minWords, maxWords, allowedLengths) {
        const candidateOrder = [...BASE_CANDIDATES, ...[...CURATED_WORD_BANK].sort()];
        let cursor = 0;
        for (let level = firstLevel; level <= lastLevel; level++) {
            const desired = minWords + ((level * 7 + 3) % (maxWords - minWords + 1));
            let selected = null;
            for (let pass = 0; pass < candidateOrder.length && !selected; pass++) {
                const base = candidateOrder[(cursor + pass) % candidateOrder.length];
                if (!allowedLengths.includes(base.length) || !/^[A-Z]+$/.test(base)) continue;
                const signature = letterSignature(base.split(''));
                if (usedLetterSets.has(signature)) continue;
                const matches = [...CURATED_WORD_BANK]
                    .filter(word => word.length >= 3 && /^[A-Z]+$/.test(word) && canSpellWithWheel(word, base.split('')))
                    .filter((word, index, array) => array.indexOf(word) === index);
                if (!matches.includes(base)) matches.push(base);
                if (matches.length < minWords) continue;
                const words = [base, ...matches.filter(word => word !== base)
                    .sort((a, b) => b.length - a.length || a.localeCompare(b))
                    .slice(0, Math.max(0, Math.min(desired, matches.length) - 1))];
                selected = { base, signature, words };
                cursor = (cursor + pass + 1) % candidateOrder.length;
            }
            if (!selected) {
                for (const base of candidateOrder) {
                    if (!allowedLengths.includes(base.length) || usedLetterSets.has(letterSignature(base.split('')))) continue;
                    const matches = [...CURATED_WORD_BANK].filter(word => word.length >= 3 && canSpellWithWheel(word, base.split('')));
                    if (matches.length >= minWords) {
                        selected = {
                            base,
                            signature: letterSignature(base.split('')),
                            words: [base, ...matches.filter(w => w !== base).sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, minWords - 1)]
                        };
                        break;
                    }
                }
            }
            if (!selected) throw new Error(`Curated level generation failed at level ${level}`);
            usedLetterSets.add(selected.signature);
            LEVELS.push({
                letters: shuffledWheel(selected.base, level),
                words: selected.words,
                tier,
                baseWord: selected.base
            });
        }
    }

    generateTierLevels(11, 30, 'early', 4, 6, [4, 5]);
    generateTierLevels(31, 70, 'middle', 6, 8, [5, 6]);
    generateTierLevels(71, 110, 'advanced', 7, 10, [6, 7]);
    generateTierLevels(111, 150, 'expert', 9, 12, [7]);

    if (LEVELS.length !== 150 || new Set(LEVELS.map(level => letterSignature(level.letters))).size !== 150) {
        throw new Error('Letter Link level data integrity check failed');
    }

    const BONUS_DICTIONARY = new Set(('ACE ACT ADD AGE AGO AHA AID AIR ALE ALL AND ANT ANY APE ARC ARE ARM ART ASH ASK ATE AWE AXE BAD BAG BAN BAR BAT BAY BED BEE BEG BET BID BIG BIN BIT BOG BOX BOY BRA BUD BUG BUS BUT BUY CAB CAN CAP CAR CAT COD COG COP COT COW CUB CUE CUP CUR CUT DAB DAD DAM DAY DEN DEW DID DIE DIG DIM DIN DIP DOE DOG DOT DRY DUB DUE DUO EAR EAT EBB EGO ELF ELM END ERA EVE EWE EYE FAN FAR FAT FED FEE FEW FIG FIN FIR FIT FIX FLY FOE FOG FOR FOX FRY FUN FUR GAP GAS GEL GEM GET GIG GIN GOD GOT GUM GUN GUY GYM HAD HAM HAS HAT HAY HEM HER HID HIM HIP HIS HIT HOB HOG HOT HUE HUG HUM HUT ICE ICK ILL INK INN ION IRE ITS JAB JAM JAR JAW JAY JET JIG JOB JOG JOY JUG JUT KEY KID KIN KIT LAB LAD LAG LAP LAW LAY LED LEG LET LID LIE LIP LIT LOG LOT LOW MAD MAN MAP MAR MAT MAY MEN MET MID MIX MOB MOM MOP MUD MUG NAG NAP NET NEW NIL NIP NOB NOD NOR NOT NOW NUT OAK OAR OAT ODD ODE OFF OIL OLD ONE OPT ORB ORE OUR OUT OWE OWL OWN PAD PAL PAN PAR PAT PAW PAY PEA PEE PEG PEN PET PIE PIG PIN PIT POD POP POT PRO PUB PUG PUN PUP PUT RAG RAN RAP RAT RAW RAY RED RIB RID RIG RIP ROB ROD ROT ROW RUB RUE RUG RUM RUN SAD SAG SAT SAW SAY SEA SEE SET SEW SHE SHY SIP SIR SIT SIX SKI SKY SOB SON SOP SOW SPA SPY SUB SUE SUM SUN TAB TAG TAN TAP TAR TEA TEE TEN THE THY TIE TIN TIP TOE TON TOO TOP TOR TOT TOW TOY TRY TUB TUG TWO USE VAN VAT VET VIA VIE VOW WAD WAG WAR WAS WAY WEB WED WET WHO WHY WIN WIT WOK WON WOO WOW YES YET YOU ZAP ZEN ZIP ZIT RATE TEAR TARE RATES TEARS TARES').split(/\s+/));

    LEVEL_PROFILES.easy
        .concat(LEVEL_PROFILES.five, LEVEL_PROFILES.six, LEVEL_PROFILES.seven, LEVEL_PROFILES.final)
        .forEach(p => p.words.split(/\s+/).forEach(w => BONUS_DICTIONARY.add(w.toUpperCase())));
    LEVELS.forEach(level => level.words.forEach(word => BONUS_DICTIONARY.add(word)));
    CURATED_WORD_BANK.forEach(word => BONUS_DICTIONARY.add(word));

    function dateKeyFromDate(date) {
        const d = date instanceof Date ? date : new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
        'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    function formatDateLabel(dateOrKey) {
        let key = '';
        if (typeof dateOrKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrKey)) {
            key = dateOrKey;
        } else {
            key = dateKeyFromDate(dateOrKey instanceof Date ? dateOrKey : new Date());
        }
        const [y, m, d] = key.split('-');
        const mon = MONTH_SHORT[Number(m) - 1] || m;
        return `${Number(d)} ${mon} ${y}`;
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function seedFromDateKey(key) {
        let h = 2166136261;
        for (let i = 0; i < key.length; i++) {
            h ^= key.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    /**
     * One very hard daily puzzle from local calendar date:
     * long wheel + many interlocking answer words.
     */
    function getDailyChallenge(date) {
        const key = dateKeyFromDate(date);
        const rand = mulberry32(seedFromDateKey(key));
        const bank = [...CURATED_WORD_BANK].filter(w => w.length >= 3 && /^[A-Z]+$/.test(w));
        const bases = [...new Set(BASE_CANDIDATES.concat(bank))]
            .filter(w => w.length >= 7 && w.length <= 8);

        const scored = bases.map(base => {
            const letters = base.split('');
            const matches = bank
                .filter(word => canSpellWithWheel(word, letters))
                .filter((word, i, arr) => arr.indexOf(word) === i)
                .sort((a, b) => b.length - a.length || a.localeCompare(b));
            if (!matches.includes(base)) matches.unshift(base);
            return { base, matches, count: matches.length };
        }).filter(item => item.count >= 12)
            .sort((a, b) => b.count - a.count || b.base.length - a.base.length || a.base.localeCompare(b.base));

        if (!scored.length) {
            // Extreme fallback — still playable
            const base = 'CERTAIN';
            const letters = base.split('');
            const matches = bank.filter(word => canSpellWithWheel(word, letters));
            return {
                dateKey: key,
                dateLabel: formatDateLabel(key),
                letters: shuffledWheel(base, seedFromDateKey(key)),
                words: [base, ...matches.filter(w => w !== base).slice(0, 13)],
                tier: 'daily',
                targetCount: Math.min(14, 1 + matches.length)
            };
        }

        // Prefer the hardest pack for the day, with seeded variety among the top tier
        const top = scored.slice(0, Math.min(48, scored.length));
        const pick = top[Math.floor(rand() * top.length)];
        const target = Math.min(22, Math.max(14, pick.count));
        const words = pick.matches.slice(0, target);
        return {
            dateKey: key,
            dateLabel: formatDateLabel(key),
            letters: shuffledWheel(pick.base, seedFromDateKey(key) + words.length),
            words,
            tier: 'daily',
            baseWord: pick.base,
            targetCount: words.length
        };
    }

    window.LetterLinkData = {
        WORLD_NAMES,
        WORLD_FALLBACKS,
        WORLD_ACCENTS,
        WORLD_ASSETS,
        LEVELS,
        BONUS_DICTIONARY,
        canSpellWithWheel,
        getDailyChallenge,
        dateKeyFromDate,
        formatDateLabel,
        MONTH_SHORT
    };
})();
