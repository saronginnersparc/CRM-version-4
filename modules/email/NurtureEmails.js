/**
 * @module Email
 * Apps Script reference for automated nurture email templates.
 * Dependencies: Nurture Automation
 */

/**
 * NurtureEmails.gs — 30-email Lead Nurturing Library
 *
 * TEST MODE ONLY.
 * Sends only to NE_TEST_EMAIL.
 * Does not read or modify CRM lead records.
 * Does not install an automatic sending trigger.
 *
 * 10 Cold emails | 10 Warm emails | 10 Hot emails
 */

var NE_TEST_MODE = true;
var NE_TEST_EMAIL = 'arevalo.innersparc@gmail.com';

var NE_BRAND_NAME = 'Inner SPARC Realty Corporation';
var NE_LOGO_URL = 'https://i.imgur.com/FGrfu8O.png';
var NE_FOOTER_URL = 'https://i.imgur.com/j4iFl10.png';

// Agent footer portraits from the supplied roster, keyed by normalized agent email.
var NE_AGENT_FOOTER_BY_EMAIL_ = {"rizielagrimas18@gmail.com":"https://i.imgur.com/kif3Vqa.png","goinnersparc25@myyahoo.com":"https://i.imgur.com/lWnQ00R.png","umaliarlene45@gmail.com":"https://i.imgur.com/f0D90zB.png","mommypropertyfinder@gmail.com":"https://i.imgur.com/FVnQsVn.png","reynantevargastugano13@gmail.com":"https://i.imgur.com/9yjqpFW.png","joytugano1984@gmail.com":"https://i.imgur.com/9yjqpFW.png","estelacaayaman@gmail.com":"https://i.imgur.com/3Owpmg9.jpeg","allyannaa@icloud.com":"https://i.imgur.com/EkEfXjs.png","jemymortin@gmail.com":"https://i.imgur.com/xnbWsG5.jpeg","czarflorante@gmail.com":"https://i.imgur.com/5mmpGjG.jpeg","labacladoes@gmail.com":"https://i.imgur.com/uBNaWc2.jpeg","nimfa.alaurin08@gmail.com":"https://i.imgur.com/9yjqpFW.png","johnpauldymendoza@gmail.com":"https://i.imgur.com/cek5Fdg.jpeg","mojicaprincesskaren779@gmail.com":"https://i.imgur.com/EhAw1tH.jpeg","cabrera.aljerico.o@gmail.com":"https://i.imgur.com/stu4maP.jpeg","yvettejeianbalaquidan@gmail.com":"https://i.imgur.com/9yjqpFW.png","pongyumo@gmail.com":"https://i.imgur.com/9yjqpFW.png","risalynyeban@gmail.com":"https://i.imgur.com/jS5uZdn.jpeg","alyssapahoyo@gmail.com":"https://i.imgur.com/9yjqpFW.png","12tenki.ito24@gmail.com":"https://i.imgur.com/a0xPO8Z.jpeg","meailyn2020@gmail.com":"https://i.imgur.com/BwyfSS0.jpeg","richardlungaycardenas@gmail.com":"https://i.imgur.com/6rHllaN.jpeg","joeyyambao14@gmail.com":"https://i.imgur.com/uZLhpyy.png","reesyanne13@gmail.com":"https://i.imgur.com/9yjqpFW.png","msjessaaaaa05@gmail.com":"https://i.imgur.com/9yjqpFW.png","jkbejo16@gmail.com":"https://i.imgur.com/9yjqpFW.png","ztoick06@gmail.com":"https://i.imgur.com/9yjqpFW.png","anniemazing2@gmail.com":"https://i.imgur.com/srojyTR.png","dellosacharlene1317@gmail.com":"https://i.imgur.com/aSzFb8o.jpeg","korndellosa@gmail.com":"https://i.imgur.com/VTmwJQU.jpeg","clarencedanielle98@gmail.com":"https://i.imgur.com/6hLmkM1.jpeg","apostolerogalapino@gmail.com0":"https://i.imgur.com/KJl5du2.jpeg","irwindgonzales6@gmail.com":"https://i.imgur.com/23Hvaku.png","innersparcgabcy@gmail.com":"https://i.imgur.com/MK3OHpW.png","libacaoga@gmail.com":"https://i.imgur.com/86pLN0n.jpeg","ireneblanca1922@gmail.com":"https://i.imgur.com/C6HYQkn.png","jhadenricafrente22@gmail.com":"https://i.imgur.com/9yjqpFW.png","jerometsantos28@gmail.com":"https://i.imgur.com/IWfxGxl.jpeg","jhoymsantos2@gmail.com":"https://i.imgur.com/kFpBXt2.jpeg","jb.ocampo@outlook.com":"https://i.imgur.com/wxPu1Ri.jpeg","lenizapasion51@gmail.com":"https://i.imgur.com/P9y05dl.jpeg","luz032069@gmail.com":"https://i.imgur.com/8DpNfRz.jpeg","violentamanny@gmail.com":"https://i.imgur.com/fBCtq32.jpeg","escarilla.mikegabriel@gmail.com":"https://i.imgur.com/9yjqpFW.png","orteganelyn18@gmail.com":"https://i.imgur.com/5MH6uYI.jpeg","nephelepanganiban@gmail.com":"https://i.imgur.com/un8OjoJ.png","veranoriel987@gmail.com":"https://i.imgur.com/z1sx4XL.jpeg","novzpretty@gmail.com":"https://i.imgur.com/9yjqpFW.png","novelynbualat01@gmail.com":"https://i.imgur.com/LyL08PP.png","delsocorropaolojustine@gmail.com":"https://i.imgur.com/i4rerTl.png","sarahjeanlopez07@gmail.com":"https://i.imgur.com/Shoq875.jpeg","francisheila05@gmail.com":"https://i.imgur.com/YUeNAyr.jpeg","trscyl@yahoo.com":"https://i.imgur.com/U9sFJLY.jpeg","lalalostfld@gmail.com":"https://i.imgur.com/9yjqpFW.png","marietonieruiz9@gmail.com":"https://i.imgur.com/9yjqpFW.png","irabelvana001@gmail.com":"https://i.imgur.com/9yjqpFW.png","yshaguiquin@gmail.com":"https://i.imgur.com/9yjqpFW.png","altheaquilao22@gmail.com":"https://i.imgur.com/9yjqpFW.png","defiestalexter@gmail.com":"https://i.imgur.com/9yjqpFW.png","cebujanokenchi5@gmail.com":"https://i.imgur.com/9yjqpFW.png","kimberlygjordankim@gmail.com":"https://i.imgur.com/9yjqpFW.png","fredericocsing1@gmail.com":"https://i.imgur.com/9yjqpFW.png","soberanogelo7@gmail.com":"https://i.imgur.com/9yjqpFW.png","hiraya.manawaripsalms465@gmail.com":"https://i.imgur.com/9yjqpFW.png","jeannell.velasquez@gmail.com":"https://i.imgur.com/9yjqpFW.png","geosssa11@gmail.com":"https://i.imgur.com/9yjqpFW.png","piasalazar600@gmail.com":"https://i.imgur.com/9yjqpFW.png","jmlejanio@gmail.com":"https://drive.google.com/file/d/1vUbk8Vx5P6myObnvbNa3O7lLgVIqm0a5/view"};

var NE_TEST_SIGNATORY = 'Nurture Test Agent';
var NE_SIGNOFF_MESSAGE = 'We’re here to help. 💙';


// ============================================================
// COMPLETE HARD-CODED LIBRARY — 30 EMAILS
// Each email has a unique subject, angle, and body.
// ============================================================

var NE_EMAIL_LIBRARY = {
  cold: [
    {
      subject: "📱 “May nakita ka na?” Bakit ang hirap sagutin?",
      angle: "Gentle check-in",
      body:
        "<p><strong>🏠 May mga bahay ka nang gusto. Ano ang kailangan para masabing bagay sa inyo?</strong></p>" +
        "<p>Nasa sofa ka na, katabi ang phone na halos ma-low battery. Bago ka matulog, naisip mong balikan yung property na nakita mo noong lunch break.</p>" +
        "<p>Binuksan mo ang saved posts. May townhouse na gusto mo ang harapan. May isa namang mas malapit sa opisina. May sinend din ang kapatid mo na may caption na “Baka ito na!”</p>" +
        "<p>Nag-message ang kasama mo: “May nakita ka na bang okay?”</p>" +
        "<p>“Meron naman. Sandali, hanapin ko lang.”</p>" +
        "<p>Nag-scroll ka pataas. Binuksan ang isang link. Binalikan ang screenshot. Yung presyong naalala mo, sa ibang unit pala. Yung layout na gusto mo, hindi mo makita kung ilang kuwarto talaga.</p>" +
        "<p>Makalipas ang ilang minuto, may tatlo ka nang naipadalang photo. Pero wala ka pa ring masabing dahilan kung alin ang magandang unahin.</p>" +
        "<p>“Alin dito yung tingin mong para sa atin?”</p>" +
        "<p>Napatingin ka ulit sa screen. Gusto mo ring malaman. 😅</p>" +
        "<p>Nakaka-excite sa simula ang makakita ng maraming posibilidad. Naiisip mo kung saan ilalagay ang gamit, kung sino ang matutuwa sa bagong kuwarto, kung paano ninyo aayusin ang unang weekend.</p>" +
        "<p>Pero may kasamang pag-aalangan kapag kailangan mo nang ipaliwanag ang pinili mong tingnan. Baka magustuhan ninyo ang bahay, tapos saka malamang hindi pala tugma ang budget o araw-araw na biyahe.</p>" +
        "<p>Kaya minsan, mas madaling mag-save na lang ulit. May bagong option, pero pareho pa rin ang tanong sa dulo ng gabi.</p>" +
        "<p><strong>💡 Baka ang kulang ay isang malinaw na simula.</strong></p>" +
        "<p>Puwedeng may isang bagay ka nang alam: ayaw mong humaba ang biyahe, kailangan ninyo ng dagdag na kuwarto, o may monthly amount kayong gustong pagbasehan. Kahit iyon muna, may direksiyon na ang usapan.</p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng magsimula ang assigned agent mo sa maliit na detalyeng iyon bago kayo magdagdag ng panibagong listings. You can start with what you already know about your family's needs.</p>" +
        "<p><strong>🔎 Mula sa “maganda ito” papunta sa “ito ang gusto kong maintindihan.”</strong></p>" +
        "<p>📍 <strong>Location:</strong> Sabihin ang lugar na madalas mong puntahan. Matutulungan ka ng agent na tingnan ang available location information at tukuyin ang route questions na kailangan pang sagutin.</p>" +
        "<p>💰 <strong>Pricing and payments:</strong> Kung may amount na nakakuha ng pansin mo, puwedeng linawin kung ano ang tinutukoy nito at hingin ang applicable payment details. Mas may basehan kaysa umasa sa caption lang.</p>" +
        "<p>🏠 <strong>Space:</strong> Kung may partikular na gamit o family routine kang iniisip, puwedeng balikan ang available layout at markahan ang sukat o arrangement na dapat pang itanong.</p>" +
        "<p>Hindi kailangang may favorite ka agad. Kahit matukoy mo lang kung bakit mo sinave ang isang bahay, mas madali nang malaman kung anong impormasyon ang hahanapin.</p>" +
        "<p>Sa susunod na magtanong ang kasama mo, baka may mas malinaw ka nang sagot: “Ito yung gusto kong intindihin kasi mukhang makakatulong sa concern natin.”</p>" +
        "<p>May pag-uusapan na kayo bukod sa itsura ng bahay. At puwede ninyong himayin iyon nang walang kailangang piliin ngayong gabi.</p>" +
        "<p><strong>💬 Sa mga bahay na sinave mo, ano ang isang detalyeng gusto mong malinawan bago mo ipakita ulit sa pamilya? Reply mo kahit iyon lang muna.</strong></p>"
    },
    {
      subject: "💬 “Basta malapit.” Ano ang nasa likod ng sagot niya?",
      angle: "Clarifying needs",
      body:
        "<p><strong>🏡 Bago pumili ng bahay, pakinggan muna kung ano ang gustong gumaan ng bawat isa.</strong></p>" +
        "<p>Linggo ng umaga. Nagkakape kayo habang bukas sa phone ang isang property listing. May bakanteng oras pa bago maglaba, kaya naisip ninyong pag-usapan kung anong bahay ang gusto ninyong hanapin.</p>" +
        "<p>“Ako, basta malapit sa trabaho,” sabi mo.</p>" +
        "<p>Itinuro ng kasama mo ang larawan. “Mas gusto ko ito. May dagdag na room.”</p>" +
        "<p>“Pero mas malayo.”</p>" +
        "<p>“Kailangan din naman natin ng space.”</p>" +
        "<p>Saglit kayong tumahimik. Kanina, masaya pa kayong tumitingin. Ngayon, parang kailangan nang mamili kung kaninong gusto ang mas mahalaga.</p>" +
        "<p>Kinuha mo ang tasa. Naisip mong sabihin na kahit anong bahay na lang. Pero alam mong babalik din ang concern mo kinabukasan, kapag maaga ka na namang aalis.</p>" +
        "<p>Nang nagtanong ka kung para saan ang dagdag na room, saka lumabas ang kuwento.</p>" +
        "<p>“Kapag may online meeting ako, sa kuwarto ako pumupuwesto. Pero doon din natutulog si bunso. Lagi kong iniisip kung magigising siya.”</p>" +
        "<p>Ikaw naman, yung huling biyahe noong Biyernes ang naaalala mo. Nakarating ka nang pagod, tapos kailangan mo pang maghanda para sa maagang pasok.</p>" +
        "<p>Pareho kayong may iniingatan. Oras mo sa daan. Pahinga ng bata. Trabahong kailangang matapos nang maayos. 💙</p>" +
        "<p>Kapag “location” at “extra room” lang ang pinag-uusapan, madaling marinig na magkaiba kayo ng gusto. Kapag kasama ang dahilan, mas naiintindihan kung bakit mahirap basta bitawan ang isang requirement.</p>" +
        "<p><strong>📝 Puwedeng isulat muna ang pangangailangan bago mag-rank ng properties.</strong></p>" +
        "<p>Ikuwento ninyo sa assigned Inner SPARC Realty Corporation agent kung ano ang gustong gumaan ng bawat isa. Mula roon, mas malinaw kung anong location o layout details ang makakatulong sa usapan ninyo.</p>" +
        "<p>Your priorities can become questions that each property needs to answer.</p>" +
        "<p>📍 <strong>Para sa biyahe:</strong> Puwedeng tingnan ang location kaugnay ng work destination at oras ng pasok mo. Aling route information ang available? Ano ang kailangan ninyong subukan mismo?</p>" +
        "<p>🏠 <strong>Para sa work setup:</strong> Puwedeng suriin ang available floor plan. Saan posibleng maglagay ng desk? May separation ba sa tulugan? Aling dimensions ang dapat pang kumpirmahin?</p>" +
        "<p>💰 <strong>Para sa pareho:</strong> Makakatulong ang paglilinaw ng pricing at payment information para malaman ninyo kung aling options ang gusto pang pag-aralan ayon sa budget na komportable sa inyo.</p>" +
        "<p>Puwede ring paghiwalayin ang talagang kailangan at ang preference na kaya pang pag-usapan. Baka kailangan ang hiwalay na puwesto para sa calls, pero flexible kayo sa laki nito. Baka may ilang lugar na puwedeng i-explore basta masuri ang biyahe.</p>" +
        "<p>Hindi nito awtomatikong sasagutin ang bawat compromise. Pero mas malinaw na kung anong kapalit ang tinatanggap ninyo at kung kaninong routine ang maaapektuhan.</p>" +
        "<p>Pagbalik ninyo sa kape at sa phone, may bago na kayong paraan ng pagtingin: “Sasagot kaya ito sa kailangan nating dalawa?”</p>" +
        "<p>Mas madaling makinig kapag naririnig na ang dahilan, hindi lang ang request.</p>" +
        "<p><strong>💬 Ano ang isang bagay na gusto mong gumaan sa susunod ninyong bahay? Ikuwento mo sa reply, kahit hindi pa ninyo napag-uusapan ang lahat.</strong></p>"
    },
    {
      subject: "💸 Bakit biglang bumigat ang hulog na kanina kaya naman?",
      angle: "Budget awareness",
      body:
        "<p><strong>🧾 Isama sa plano ang buwang may sabay-sabay na kailangang bayaran.</strong></p>" +
        "<p>Kakatapos mo lang maglista ng household expenses sa likod ng isang lumang resibo. Renta, kuryente, tubig, grocery. Binawas mo sa inaasahang kita, saka tiningnan ulit ang monthly amount sa property post.</p>" +
        "<p>“Mukhang kaya natin,” sabi mo sa kasama mo.</p>" +
        "<p>Lumapit siya, may hawak na school notice. “Kasama na rito yung enrollment next month?”</p>" +
        "<p>Huminto ang ballpen mo.</p>" +
        "<p>Binuksan mo ang calendar. May enrollment nga. May maintenance pa ng motor. Yung isang gastos na akala mo sa susunod pa, ngayong buwan pala kailangang ihanda.</p>" +
        "<p>Bumalik ka sa calculator. Kanina, may natitira pang maayos na allowance. Ngayon, ilang beses mo nang inuulit ang parehong numbers, umaasang may nakalimutan ka lang ibawas nang sobra.</p>" +
        "<p>“Gusto ko naman yung bahay,” sabi mo. “Ayoko lang na pag may biglang kailangan, wala na tayong malapitan.”</p>" +
        "<p>Mahirap sabihin iyon kapag pareho kayong excited. Parang ikaw yung pumipigil sa planong matagal na ninyong gustong simulan.</p>" +
        "<p>Pero may dahilan ang pag-iingat mo. May mga gastusing hindi puwedeng sabihang maghintay muna. At gusto mong maintindihan kung paano makakasabay ang bayad sa bahay sa buhay na meron kayo ngayon.</p>" +
        "<p><strong>💡 Mas madaling magplano kapag malinaw ang amount, petsa, at saklaw ng bayad.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng tulungan ka ng assigned agent na himayin ang available pricing at payment information para sa property na pinag-aaralan mo. Kayo pa rin ang magtatakda kung anong budget ang komportable sa pamilya.</p>" +
        "<p>The starting point is a clear computation you can actually discuss at home.</p>" +
        "<p>💰 <strong>Ano ang unang ihahanda?</strong> Puwedeng tukuyin ang applicable upfront payments, kailan kailangan ang mga ito, at kung may ibang charges na dapat pang hingan ng breakdown.</p>" +
        "<p>📆 <strong>Ano ang susunod na babayaran?</strong> Makakatulong na maunawaan ang payment stages, due dates, at kung alin ang sample computation o nakadepende pa sa financing terms at approval. Hindi sapat na isang monthly figure lang ang alam.</p>" +
        "<p>🔎 <strong>Ano ang hindi pa kasama o kumpirmado?</strong> Puwedeng ilista ang estimates at pending details para hindi sila aksidenteng mabilang na final. Kung may hindi malinaw, iyon muna ang ipatanong bago ninyo gamitin sa sariling budget.</p>" +
        "<p>Kapag mas malinaw na ang property figures, puwede ninyo itong itabi sa calendar ng household expenses. Isama yung buwang may enrollment o taunang bayarin, hindi lang yung buwang kakaunti ang gastos.</p>" +
        "<p>Baka ang concern ay sabay-sabay na dates. Baka mas mataas pala ang kailangang ihanda kaysa inaakala. Baka may tanong lang sa computation na puwedeng linawin bago kayo magpatuloy sa pag-aaral ng option.</p>" +
        "<p>Anuman ang lumabas, mas may basehan ang usapan ninyo.</p>" +
        "<p>Yung resibong puno ng numbers, puwede nang maging simula ng mas maayos na plano. Makakapag-usap kayo tungkol sa bahay habang may puwang pa rin para sa ibang pangangailangan ng pamilya.</p>" +
        "<p>Hindi kailangang piliting maging komportable sa halagang hindi pa ninyo lubos naiintindihan.</p>" +
        "<p><strong>💬 Sa budget ninyo, alin ang mas gusto mong malinawan muna: ang unang cash out o ang mga susunod na bayad? Reply mo kung saan ka napapahinto sa computation.</strong></p>"
    },
    {
      subject: "🚦 “Malapit naman.” Kumusta kapag galing ka sa closing shift?",
      angle: "Location and accessibility",
      body:
        "<p><strong>📍 Ang location ay kasama sa araw mo kahit tapos na ang trabaho.</strong></p>" +
        "<p>Nakasara na ang tindahan. Inilagay mo sa bag ang tumbler, nagpaalam sa katrabaho, at binuksan ang phone para tingnan kung anong oras ka posibleng makarating sa bahay.</p>" +
        "<p>May message ang kapatid mo: “Dadaan ka pa ba sa botika?”</p>" +
        "<p>“Oo. Pauwi na.”</p>" +
        "<p>Sa unang sakay, nakaupo ka agad. Sa lipatan, doon ka naghintay. Dumating ang susunod na sasakyan pero puno, kaya tumabi ka muna para magpalampas.</p>" +
        "<p>Habang naghihintay, binalikan mo yung listing na nakita mo kanina. Maganda ang bahay. May nakalagay pang nearby establishments.</p>" +
        "<p>Napaisip ka: “Kung doon ako uuwi, may masasakyan pa kaya sa oras na ito?”</p>" +
        "<p>Hindi iyon ang unang pumasok sa isip mo noong tinitingnan mo ang sala at mga kuwarto. Pero ngayon, hawak mo ang bag at iniisip ang isa pang stop sa botika, parang mas mahalaga nang malaman ang sagot.</p>" +
        "<p>Madaling matuwa sa maikling pagitan ng dalawang lugar sa mapa. Ang mahirap tantiyahin ay yung hintayan, lipatan, at lakad kapag pagod ka na o iba ang oras ng uwi mo.</p>" +
        "<p>May mga gabing may lakas ka pa para sa dagdag na sakay. May mga gabing gusto mo na lang makauwi, makakain, at maihanda ang gamit para bukas.</p>" +
        "<p>Kaya may bigat ang tanong mo. Gusto mong malaman kung kaya mong ulitin ang rutang iyon sa ordinaryong araw, kasama ang totoong schedule mo.</p>" +
        "<p><strong>🧭 Gawin nating mas specific ang “accessible.”</strong></p>" +
        "<p>Yung biyahe mong pinakamahirap ngayon ang puwede mong ikuwento sa assigned Inner SPARC Realty Corporation agent. Makakatulong iyon sa pagtukoy ng location at access details na mahalaga sa iyo.</p>" +
        "<p>Your usual journey can be a starting point, even if you are still exploring where to live.</p>" +
        "<p>🚏 <strong>Buong biyahe:</strong> Puwedeng alamin ang available access information at ilista ang mga sakay, transfers, o huling lakad na kailangan mong i-check. Mas malinaw kung saan mismo may kulang na impormasyon.</p>" +
        "<p>🕒 <strong>Totoong oras:</strong> Kung closing shift ka, mahalagang suriin ang transport options sa oras ng uwi mo. Kung maagang pasok ang kasama mo, may sarili rin siyang route na dapat pag-aralan. Hindi pareho ang bawat schedule.</p>" +
        "<p>🛒 <strong>Kasamang errands:</strong> Isama ang botika, school drop-off, o palengke kung regular na bahagi sila ng lakad ninyo. Makakatulong ang agent na tukuyin ang location details na relevant sa mga stop na iyon.</p>" +
        "<p>Ang actual availability ng sakay, travel time, at kondisyon ng ruta ay kailangan pa ring i-verify sa angkop na oras. Puwedeng maging guide ang mapa at access details, tapos kayo ang susubok kung practical sa inyo.</p>" +
        "<p>Sa susunod na makita mo ang bahay sa listing, may mas malinaw ka nang gustong alamin bukod sa address.</p>" +
        "<p>“Ano ang magiging uwi ko pagkatapos ng shift?”</p>" +
        "<p>Kapag may sagot na roon, mas makikita mo kung paano sasabay ang location sa buhay ninyo. Pati yung simpleng pagdaan sa botika, kasama sa pagpili.</p>" +
        "<p><strong>💬 Aling bahagi ng biyahe mo ang pinakanakakapagod ngayon? Ikuwento mo sa reply; doon muna tayo magsimula.</strong></p>"
    },
    {
      subject: "📲 Bakit humaba ang listahan kahit buong gabi kang pumili?",
      angle: "Reducing overwhelm",
      body:
        "<p><strong>🗂️ May paraan para masulit ang oras ninyo kahit marami pang options.</strong></p>" +
        "<p>Biyernes ng gabi. May hawak kang notebook at bukas ang family chat. Napagkasunduan ninyong tingnan kung alin sa mga bahay ang gusto pa ninyong alamin ngayong weekend.</p>" +
        "<p>“Tatlo lang muna,” sabi ng kasama mo. “Para may matapos tayo.”</p>" +
        "<p>Sinulat mo ang unang property. Habang hinahanap ang pangalawa, may lumabas na bagong post. Mas maliwanag ang photos. May isa pang ni-recommend sa comments.</p>" +
        "<p>“Sandali, tingnan mo rin ito.”</p>" +
        "<p>Maya-maya, walo na ang nakalista.</p>" +
        "<p>Sa isa, hindi mo makita ang payment details. Sa isa, walang malinaw na location pin. Yung isa naman, maganda ang kitchen pero mukhang kulang ang kuwartong kailangan ninyo.</p>" +
        "<p>“So alin ang uunahin natin?”</p>" +
        "<p>Tiningnan mo ang oras. Halos isang oras na pala kayong nakaupo. May nadagdag sa notebook, pero wala pa ring nabawas sa kailangang pag-isipan.</p>" +
        "<p>Nakakapagod kapag bawat bagong option ay parang panibagong homework. Kailangan mong hanapin ang presyo, balikan ang layout, ipaliwanag sa kasama mo, tapos tandaan kung ano pa ang kulang.</p>" +
        "<p>At dahil ayaw mong may mamiss na mas magandang bahay, hirap ka ring magtanggal. Baka yung hindi mo pinansin ang mas bagay pala sa inyo.</p>" +
        "<p>Unti-unting nagiging mabigat buksan ang listahan. Yung oras na inilaan ninyo para magplano, nauubos sa paglipat mula sa isang post papunta sa susunod.</p>" +
        "<p><strong>🎯 Lagyan muna ng simpleng batayan ang bawat option.</strong></p>" +
        "<p>Puwedeng simulan ng assigned Inner SPARC Realty Corporation agent sa mga bagay na ayaw ninyong mawala sa isang bahay. Kahit dalawa muna, may babalikan na kayong guide kapag may bagong listing.</p>" +
        "<p>For example: a location range you want to explore and a space requirement your family needs.</p>" +
        "<p>✅ <strong>May dahilan para balikan:</strong> Kung tugma sa initial priorities, puwedeng suriin ang available details para makita kung ano pa ang dapat alamin. May malinaw na dahilan kung bakit nasa shortlist.</p>" +
        "<p>❓ <strong>May sagot pang hinihintay:</strong> Kung mukhang relevant pero kulang ang presyo o layout information, puwedeng tulungan ka ng agent na tukuyin ang specific na tanong. Hindi mo kailangang ulitin ang buong review habang wala pa ang detail na iyon.</p>" +
        "<p>📌 <strong>Hindi tugma sa ngayon:</strong> Kung lampas sa limit na napag-usapan ninyo, puwede munang itabi. Baka gusto mo pa rin ang design; puwedeng tandaan kung anong feature ang nagustuhan mo nang hindi ito laging kasali sa pagpipilian.</p>" +
        "<p>Kasama sa pag-aayos ang paglilinaw ng applicable payment information, locations, at available layouts. Kapag pare-pareho ang categories, mas madali mong makita kung may dahilan para magdagdag ng bagong option.</p>" +
        "<p>Hindi kailangang ubusin ang weekend sa lahat ng nasa notebook. Baka may dalawang kailangan lang ng sagot sa email. Baka may isa nang malinaw na hindi pasok sa kailangan ninyo.</p>" +
        "<p>Sa pagtatapos ng usapan, puwedeng mas maikli ang listahan at mas malinaw ang dahilan ng bawat natira.</p>" +
        "<p>May oras ka pang isara ang phone at makasama ang pamilya pagkatapos magplano. 🙂</p>" +
        "<p><strong>💬 Ano ang isang requirement na gusto mong gawing guide sa paghahanap? Reply mo iyon; hindi kailangang kumpleto na ang listahan mo.</strong></p>"
    },
    {
      subject: "🏠 Yung bakanteng room ngayon, sino kaya ang gagamit bukas?",
      angle: "Future planning",
      body:
        "<p><strong>🌱 Isama sa floor plan ang pagbabagong pinag-uusapan na ninyo.</strong></p>" +
        "<p>Sabado ng hapon. Inaayos mo ang mga damit sa cabinet nang tumawag si Nanay. Galing siya sa checkup at may susunod pang appointment sa makalawa.</p>" +
        "<p>“Diyan muna kaya ako matulog ng ilang gabi?” tanong niya.</p>" +
        "<p>“Sige, Ma. Ayusin lang namin yung tutulugan mo.”</p>" +
        "<p>Pagkababa ng tawag, tumingin ka sa ekstrang kutson. Kasya naman sa sala, pero kailangang ilipat ang mesa. May maagang work call ang kasama mo sa Lunes, at doon din siya naglalagay ng laptop.</p>" +
        "<p>Nag-usap kayo kung paano pagkakasyahin ang ilang araw. Kaya naman gawan ng paraan. Pero habang naglilipat ng gamit, naalala mo ang bahay na tinitingnan ninyo online.</p>" +
        "<p>“Kung lilipat tayo, gusto kong maisama sa plano yung ganitong bisita ni Nanay.”</p>" +
        "<p>Binuksan ninyo ang floor plan. May isang room na naiisip mong gawing storage. Ngayon, may ibang posibilidad ka nang nakikita.</p>" +
        "<p>Hindi mo naman alam ang lahat ng mangyayari sa susunod na taon. Baka mas dumalas ang work from home. Baka may batang mangailangan ng sariling study area. Baka paminsan-minsan lang talaga makitulog si Nanay.</p>" +
        "<p>Ang gusto mo, may mapag-isipan kayong arrangement bago kayo masyadong ma-attach sa itsura ng bahay.</p>" +
        "<p>May kaba rin sa pagpaplano para sa pagbabago. Ayaw mong sobra ang ihanda para sa hindi pa sigurado. Ayaw mo ring matapos ang pagpili, saka ninyo mapansing may pangangailangang napag-usapan na pala pero hindi naisama.</p>" +
        "<p><strong>📐 Isang realistic na pagbabago muna ang ilapat sa layout.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng tulungan ka ng assigned agent na suriin ang available property layouts gamit ang sitwasyong inaasahan ninyo. Hindi kailangang buuin agad ang plano para sa bawat posibleng stage ng buhay.</p>" +
        "<p>Start with the change that already comes up in your family conversations.</p>" +
        "<p>🛏️ <strong>Kung may pansamantalang makikitira:</strong> Tingnan kung saan posibleng matulog, saan ilalagay ang gamit, at paano makakapunta sa banyo. Kung may access o mobility needs, puwedeng tukuyin ang dimensions at features na dapat pang kumpirmahin.</p>" +
        "<p>💻 <strong>Kung magiging work area ang room:</strong> Isama ang desk, upuan, at oras ng calls. Makakatulong ang available floor plan para makita kung aling arrangements ang gusto mong pag-aralan at kung saan kulang pa ang detalye.</p>" +
        "<p>💰 <strong>Kung ibang layout ang kailangan:</strong> Puwedeng linawin ang available options at applicable pricing information. Kailangan pa ring timbangin ninyo ang dagdag na space laban sa budget na kaya ninyong paghandaan.</p>" +
        "<p>Mahalaga ring itanong ang relevant property rules bago mag-assume na puwedeng baguhin o i-convert ang isang bahagi. Ang posibleng arrangement sa isip ay kailangan pa ring itugma sa actual details.</p>" +
        "<p>Pagdating ni Nanay, may kutson na kayong naihanda. At para sa property search, may malinaw ka nang bagong tanong: “Paano gagana ang bahay na ito kapag kasama namin siya?”</p>" +
        "<p>Mas konkreto na ang pagtingin mo sa bakanteng room. May tao at pangangailangang kasama sa plano.</p>" +
        "<p><strong>💬 Anong pagbabagong napag-uusapan na ninyo ang gusto mong maisama sa pagtingin ng layout? Ikuwento sa reply kahit isang sitwasyon lang.</strong></p>"
    },
    {
      subject: "💭 “Magtatanong lang sana ako…” Bakit hindi mo ma-send?",
      angle: "Question discovery",
      body:
        "<p><strong>💬 May puwang para sa tanong mo kahit nagsisimula ka pa lang magplano.</strong></p>" +
        "<p>Lunch break mo. May ilang minuto ka pa bago bumalik sa trabaho, kaya binuksan mo yung property post na sinend ng officemate mo.</p>" +
        "<p>May amount sa caption na gusto mong maintindihan. Tinap mo ang message button at nag-type: “Hello, para saan po yung price na nakalagay?”</p>" +
        "<p>Binasa mo ulit. Dinagdagan mo ng “Nagtitingin pa lang po kami.”</p>" +
        "<p>Tapos binura mo ang buong message.</p>" +
        "<p>Naalala mong wala pa pala kayong final budget. Hindi pa kayo nakakapag-usap tungkol sa location. At kung tanungin ka kung kailan magvi-viewing, wala ka pang maibibigay na araw.</p>" +
        "<p>“Saka na lang kapag mas ready na,” sabi mo sa sarili mo.</p>" +
        "<p>Nag-screenshot ka na lang bago bumalik sa trabaho.</p>" +
        "<p>Kinagabihan, ipinakita mo iyon sa kasama mo. “Ano raw yung amount na ito?” tanong niya.</p>" +
        "<p>“Hindi ko pa naitanong.”</p>" +
        "<p>Doon mo naramdaman yung hirap: kailangan mo ng impormasyon para malaman kung puwedeng isama sa plano, pero nag-aalangan kang magtanong dahil hindi pa buo ang plano.</p>" +
        "<p>Baka iniisip mong basic lang ang tanong. Baka nakakahiya kung hindi mo alam ang ibig sabihin ng down payment o ng sample monthly figure. Baka ayaw mo lang magsimula ng usapang hindi mo pa kayang ituloy.</p>" +
        "<p>May saysay ang pag-iingat mo sa oras at sa expectations. Pero may saysay rin ang simpleng paghingi ng paliwanag. Doon madalas nagsisimulang maging mas malinaw ang susunod na dapat pag-isipan.</p>" +
        "<p><strong>🔎 Puwedeng ang pakay ng unang message ay maintindihan ang isang detalye.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwede mong sabihin sa assigned agent na nasa early planning stage ka at may specific ka munang gustong alamin. That gives the conversation a clear starting point.</p>" +
        "<p>Hindi mo kailangang magbigay ng moving date para maituro ang linyang hindi mo maintindihan.</p>" +
        "<p>🧾 <strong>Kung amount ang tanong:</strong> Ipadala ang post o screenshot at ituro ang figure. Matutulungan ka ng agent na linawin kung ano ang tinutukoy nito at kung anong current pricing o payment information ang dapat pang hingin.</p>" +
        "<p>🏠 <strong>Kung layout ang tanong:</strong> Sabihin kung aling room o feature ang napansin mo. Puwedeng tukuyin ang available floor plan at ang details na kulang bago mo maisip kung bagay sa inyo.</p>" +
        "<p>📍 <strong>Kung location ang tanong:</strong> Puwedeng magsimula sa area o destination na mahalaga sa iyo. Mas specific ang sagot na hahanapin kaysa sa general na “okay po ba yung location?”</p>" +
        "<p>Kung hindi mo pa alam ang tamang tawag sa detail, puwede mo namang ituro lang. “Yung nasa ibaba ng photo” is a workable place to begin.</p>" +
        "<p>Kapag malinaw na ang isang sagot, maaari mo muna itong dalhin sa usapan ninyo sa bahay. Baka may follow-up kayo. Baka sapat muna iyon para sa ngayon.</p>" +
        "<p>Yung message na binura mo noong lunch break, puwedeng manatiling maikli. Hindi kailangang may kasamang buong plano para maging mahalaga ang tanong mo.</p>" +
        "<p><strong>💬 Ano yung gusto mong itanong pero hindi mo pa ma-send? I-reply mo sa sariling salita mo, o ituro ang linya sa listing na gusto mong maintindihan.</strong></p>"
    },
    {
      subject: "🧾 “Mas mura ito.” Pareho na ba ang pinagkumpara ninyo?",
      angle: "Comparison awareness",
      body:
        "<p><strong>⚖️ Bago sabihing mas mura, alamin muna kung ano ang tinutukoy ng presyo.</strong></p>" +
        "<p>May dalawang property screenshot sa phone mo. Inilagay mo silang magkatabi habang may hawak na calculator ang kasama mo.</p>" +
        "<p>“Mas mababa ito,” sabi niya, sabay turo sa unang post. “Malaki rin yung difference.”</p>" +
        "<p>Tumango ka. Pabor ka rin sana roon. Pero nang i-zoom mo ang caption, may maliit na linyang hindi mo napansin kanina.</p>" +
        "<p>Yung amount sa unang screenshot, initial payment pala ang tinutukoy. Sa pangalawa, may sample monthly figure. Hindi pala pareho ang category na pinagtatabi ninyo.</p>" +
        "<p>“Ay, teka. Hindi pa natin alam yung total nito.”</p>" +
        "<p>Binuksan ninyo ang ibang photos. May cabinets sa isang unit. Sa kabila, hindi malinaw kung kasama ang nasa larawan. May date rin ang isang post na matagal na pala.</p>" +
        "<p>Kanina, parang simple ang sagot. Ngayon, may listahan na kayo ng hindi pa alam.</p>" +
        "<p>Nakakabawas ng confidence iyon, lalo na kung nasabi mo na sa pamilya na may nakita kang mas abot-kaya. Ayaw mong isipin nilang pabago-bago ka. Gusto mo lang masigurong tama ang basehan bago kayo masyadong umasa.</p>" +
        "<p>Kapag malaki ang desisyon, natural na kumapit sa figure na madaling makita. Pero yung halagang nasa post ay may paliwanag at terms na kailangan ding maintindihan.</p>" +
        "<p>At sa bahay, may mga gastos pang kayo mismo ang maghahanda: paglipat ng gamit, kailangang bilhin, at regular na pamasahe o gasolina ayon sa magiging routine ninyo.</p>" +
        "<p><strong>📋 Magsimula sa dalawang halagang nakakuha ng pansin mo.</strong></p>" +
        "<p>Kung magkaiba pala ang ibig sabihin ng amounts sa posts, may makakatulong sa paglilinaw. Maaaring daanan ng assigned Inner SPARC Realty Corporation agent ang available details para maintindihan mo kung ano ang binabasa mo.</p>" +
        "<p>You do not need a final shortlist to ask what an advertised amount means.</p>" +
        "<p>💰 <strong>Price and payment terms:</strong> Puwedeng balikan ang applicable total price, upfront amounts, payment stages, at financing assumptions para sa bawat option. Kung magkaiba ang basis ng quotations, mahalagang maipaliwanag muna iyon.</p>" +
        "<p>🏠 <strong>Layout and inclusions:</strong> Matutulungan ka ng agent na tukuyin ang available floor plans at written inclusion details. Mas may basehan kaysa ipagpalagay na lahat ng nasa display photo ay kasama.</p>" +
        "<p>🚗 <strong>Location and your own expenses:</strong> Puwedeng suriin ang locations kaugnay ng routine ninyo. Kayo naman ang makakapagtantiya ng sariling travel at move-in costs gamit ang actual needs ninyo.</p>" +
        "<p>❓ <strong>Pending information:</strong> Kung walang amount o malinaw na sagot sa isang category, isulat na hindi pa kumpirmado. Hindi kailangang punan ng hula para lang makumpleto ang comparison.</p>" +
        "<p>Posibleng manatiling mas gusto ninyo ang unang option kapag malinaw na ang lahat. Posible ring may ibang advantage ang pangalawa na mahalaga sa pamilya ninyo.</p>" +
        "<p>Anuman ang maging preference, mas maiintindihan ninyo kung saan ito nanggaling.</p>" +
        "<p>Sa susunod na sabihin mong “mas pasok ito sa plano natin,” may breakdown ka nang puwedeng ipakita. Kasama ang alam na ninyo, at malinaw din kung ano pa ang hinihintay.</p>" +
        "<p><strong>💬 May amount ka bang nakita sa property post na hindi mo maintindihan? Ituro mo sa reply; puwede nating linawin iyon kahit tumitingin ka pa lang.</strong></p>"
    },
    {
      subject: "⏳ “Bakit wala pa?” May dahilan ka namang maghintay.",
      angle: "Reassurance without pressure",
      body:
        "<p><strong>💙 Puwedeng may direksiyon ang paghahanap kahit wala ka pang final na sagot.</strong></p>" +
        "<p>May reunion sa bahay ng pinsan mo. Habang kumukuha ka ng pagkain, may nagtanong kung kumusta na ang paghahanap ninyo ng property.</p>" +
        "<p>“Pinag-aaralan pa namin,” sagot mo.</p>" +
        "<p>“Hanggang ngayon? Akala ko may gusto na kayo.”</p>" +
        "<p>Napangiti ka na lang at nagtanong tungkol sa anak niya. Pero dala mo pa rin ang tanong nang makauwi ka.</p>" +
        "<p>Binuksan mo ang folder ng property notes. May option ka nang gustong maintindihan pa. May computation na pinadala. May isang payment stage na hindi mo maipaliwanag, at hindi pa kayo nakakapag-usap nang maayos ng kasama mong naka-night shift.</p>" +
        "<p>Bigla mong naisip maghanap ulit ng ibang bahay. Baka may mas madaling pagdesisyunan. Baka kapag may bago kang naipakita, hindi na mukhang walang nangyayari.</p>" +
        "<p>Pero pagtingin mo sa notes, hindi naman bagong listing ang kailangan mo ngayong gabi.</p>" +
        "<p>Kailangan mong malaman kung ano ang ibig sabihin ng payment line. At kailangan ninyo ng oras na pareho kayong gising at hindi nagmamadali.</p>" +
        "<p>Mahirap lang ipaliwanag iyon sa maikling kuwentuhan. Sa labas, parang matagal kang pumili. Sa loob ng bahay, may totoong concerns na gusto ninyong maintindihan nang magkasama.</p>" +
        "<p>May bigat ang desisyong ito para sa inyo. Kasama ang perang ihahanda, routines na magbabago, at responsibilidad na hindi lang isang tao ang hahawak.</p>" +
        "<p><strong>📝 Pangalanan muna kung ano ang hinihintay mo.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng tulungan ka ng assigned agent na tukuyin ang impormasyong kulang pa para sa option na pinag-aaralan ninyo. You can ask for clarity without setting a decision date today.</p>" +
        "<p>🔎 <strong>Kung may hindi malinaw na figure:</strong> Ituro ang payment line at hingin ang applicable explanation o updated computation. Kung estimate pa ang bahagi nito, mahalagang alam ninyo iyon bago gamitin sa plano.</p>" +
        "<p>📐 <strong>Kung may tanong sa layout:</strong> Tukuyin ang room o arrangement na pinag-uusapan ninyo. Puwedeng suriin ang available references at ilista ang kailangan pang kumpirmahin.</p>" +
        "<p>🤝 <strong>Kung family conversation ang kailangan:</strong> Puwedeng ipunin ang relevant details at open questions para pareho ninyong mabasa. Sabihin sa agent kung email muna ang practical na paraan para matanggap ninyo ang impormasyon.</p>" +
        "<p>Kung may applicable dates o terms ang property information, makakatulong ding malinaw kung alin ang current at alin ang kailangan pang ipa-update kapag binalikan ninyo. Hindi kailangang mag-assume na pareho ang details habang lumilipas ang panahon.</p>" +
        "<p>Sa ganitong paraan, may maayos kang sagot para sa sarili mo: “Ito ang kulang pa, at ito ang gusto naming pag-usapan.”</p>" +
        "<p>Hindi mo kailangang ipaliwanag ang buong proseso sa bawat nagtatanong. Mas mahalagang naiintindihan ninyong dalawa kung bakit kayo naghihintay o nagpapatuloy.</p>" +
        "<p>Puwede mong isara ang folder ngayong gabi nang may malinaw na note para bukas. May susunod na tanong, may oras para sa pamilya, at wala munang kailangang piliting sagot.</p>" +
        "<p><strong>💬 Ano ang mas makakatulong sa iyo ngayon: malinawan sa isang detail, o magkaroon muna ng oras na mapag-usapan ninyo ito? Reply mo kung nasaan kayo sa ngayon.</strong></p>"
    },
    {
      subject: "📆 Binuksan mo ulit ang saved listing. Ano na ang nagbago?",
      angle: "Low-pressure re-engagement",
      body:
        "<p><strong>🔄 Puwedeng bumalik sa paghahanap gamit ang plano mo ngayon.</strong></p>" +
        "<p>Nag-aayos ka ng phone storage nang makita mo ang folder na “House options.” May mga screenshot pa mula noong huling beses kayong seryosong nagtingin.</p>" +
        "<p>Binuksan mo ang isa. Naalala mo agad kung bakit mo iyon sinave: maayos ang layout at malapit sa opisina mong pinapasukan noon.</p>" +
        "<p>Kaya lang, iba na ang branch mo ngayon. Nagbago rin ang schedule ng kasama mo. Yung perang balak ninyong ilaan sa paglipat, may bahagi nang napunta sa kailangang ipaayos sa kasalukuyang bahay.</p>" +
        "<p>“Tingnan kaya natin ulit?” tanong mo.</p>" +
        "<p>“Sige. Pero hindi ko na maalala kung para saan yung amount diyan.”</p>" +
        "<p>Nag-scroll ka sa lumang usapan. May sagot tungkol sa rooms. May location pin. May computation na may petsa pa noong una kayong nag-inquire.</p>" +
        "<p>Parang ang dami mong kailangang habulin bago ka makapagtanong ulit.</p>" +
        "<p>Iniisip mo rin kung awkward bumalik matapos ang mahabang tahimik. Baka kailangan mong ipaliwanag kung bakit hindi natuloy. Baka mas madaling maghanap na lang ng bagong post at magsimula mula umpisa.</p>" +
        "<p>Pero may silbi pa rin yung mga una ninyong napag-usapan. Alam mo pa rin na kailangan ninyo ng hiwalay na sleeping area para sa bata. Alam mo ring mas gusto ninyo ang layout na madaling ayusin gamit ang kasalukuyang furniture.</p>" +
        "<p>Ang nagbago ay ruta, budget planning, at timing. Puwedeng doon muna magsimula ang pagbabalik.</p>" +
        "<p><strong>📌 Ihiwalay ang gusto pa rin ninyo sa kailangan nang i-update.</strong></p>" +
        "<p>Kahit isang update tungkol sa sitwasyon mo ngayon, makakatulong na sa assigned Inner SPARC Realty Corporation agent na malaman kung anong information ang relevant pa sa iyo. You can pick up the conversation without rebuilding the whole plan.</p>" +
        "<p>Hindi kailangang ikuwento ang lahat ng nangyari sa pagitan. Puwedeng sabihin lang, “Iba na ang work location ko, pero ganito pa rin ang space na kailangan namin.”</p>" +
        "<p>📍 <strong>Bagong routine:</strong> Puwedeng suriin ang dating property location kaugnay ng bago mong destination at schedule. Baka relevant pa rin ito; baka may ibang areas na mas gusto mong i-explore ngayon.</p>" +
        "<p>💰 <strong>Bagong budget plan:</strong> Matutulungan ka ng agent na humingi ng current pricing at payment details at linawin ang mga ito. Yung lumang computation ay reference ng dating usapan, kaya kailangang i-check bago gamitin ulit.</p>" +
        "<p>🏠 <strong>Mga kailangan na nananatili:</strong> Puwedeng balikan ang layout requirements at ihambing sa available options. Kasama rito ang pagkumpirma kung current pa ang availability at details ng mismong property na sinave mo.</p>" +
        "<p>🗓️ <strong>Timing ninyo ngayon:</strong> Kung wala pa ring target moving date, puwedeng malinaw na information update muna ang pakay mo. May pakinabang pa rin ang pag-alam kung aling options ang tugma sa bagong sitwasyon.</p>" +
        "<p>Kapag inayos mo ulit ang folder, may notes ka nang batay sa buhay ninyo ngayon. May mga sagot na puwedeng panatilihin, may mga kailangang palitan, at may ilang option na baka hindi na relevant.</p>" +
        "<p>Mas magaan balikan ang paghahanap kapag hindi mo kailangang ipilit ang dating plano. May puwang para sa mga nagbago habang inaasikaso ninyo ang pamilya.</p>" +
        "<p><strong>💬 Ano ang isang nagbago mula noong huli kang tumingin ng bahay? Ikuwento mo sa reply, kahit wala ka pang balak ituloy ang search ngayon.</strong></p>"
    }
  ],
  warm: [
    {
      subject: "🧾 Halos pareho ang presyo. Bakit magkaiba ang kailangang ihanda?",
      angle: "Overall affordability",
      body:
        "<p><strong>💰 Dalawang quotation, dalawang magkaibang unang buwan.</strong></p>" +
        "<p>Tapos na ang hapunan. Inusog mo ang lalagyan ng ulam para mailatag sa mesa ang dalawang quotation na ilang araw mo nang gustong pagtabihin.</p>" +
        "<p>“Konti lang pala ang difference,” sabi ng asawa mo, hawak ang unang printout. “Baka doon na tayo sa mas gusto nating layout.”</p>" +
        "<p>Tumango ka. Pareho ninyong nagustuhan iyon noong ipinakita ang floor plan. Para sa iyo, magandang balita na halos magkalapit ang presyo ng dalawang options.</p>" +
        "<p>Kinuha mo ang highlighter at hinanap ang unang kailangang bayaran.</p>" +
        "<p>Sa isang quote, mas malaki ang initial cash out. Sa kabila, iba ang hati ng mga bayad, pero may due date na kasabay pa ng kasalukuyan ninyong renta. May isang charge ring hindi ninyo alam kung kasama na sa total.</p>" +
        "<p>“Teka, alin dito ang kailangan nating hawak bago magsimula?”</p>" +
        "<p>Binaligtad ng asawa mo ang papel. “Akala ko yung monthly lang ang ikukumpara natin.”</p>" +
        "<p>Nawala sandali ang excitement. Ayaw mong magmukhang binabawi mo ang pagkagusto sa bahay. Pero iba ang pakiramdam kapag ang perang akala mong puwedeng ihanda paunti-unti ay baka kailangan pala nang mas maaga.</p>" +
        "<p>May budget na kayo. Ang hindi pa malinaw ay kung paano tatama sa budget na iyon ang bawat payment stage.</p>" +
        "<p>Doon mo napansing puwedeng magkalapit ang presyo pero magkaiba ang bigat sa unang buwan, sa susunod na mga buwan, at sa paglipat sa ibang payment phase.</p>" +
        "<p><strong>📋 Basahin ang dalawang quote sa parehong pagkakasunod.</strong></p>" +
        "<p>Puwede ninyong daanan ang dalawang quotation kasama ang assigned Inner SPARC Realty Corporation agent, mula unang cash out hanggang sa mga kasunod na bayad. Mas makikita ninyo kung aling arrangement ang komportable sa household ninyo.</p>" +
        "<p>A useful comparison shows what is due, when it is due, and what still needs confirmation.</p>" +
        "<p>💵 <strong>Unang cash out:</strong> Aling amounts ang kailangang ihanda sa simula? Puwedeng humingi ng malinaw na breakdown at tukuyin kung anong charges ang kasama o hiwalay, batay sa written terms ng bawat option.</p>" +
        "<p>📆 <strong>Payment sequence:</strong> Ano ang kasunod ng unang bayad, at kailan? Mas madaling makita ang sabay-sabay na obligasyon kapag nasa isang timeline ang property payments at sarili ninyong regular na bills.</p>" +
        "<p>🔎 <strong>Basis ng computation:</strong> Pareho ba ang financing assumptions at period na ginamit? Kung may estimated amounts o terms na dependent pa sa approval, dapat malinaw iyon sa paghahambing.</p>" +
        "<p>📝 <strong>Mga kulang na detalye:</strong> Puwedeng ilista muna ang charge o due date na wala pang paliwanag. May specific kayong follow-up sa halip na magdesisyon gamit ang hindi pa kumpletong total.</p>" +
        "<p>Kapag inayos ninyo ulit ang dalawang papel sa mesa, mas malinaw na kung saan talaga nagkakaiba ang options.</p>" +
        "<p>Baka piliin pa rin ninyong pag-aralan ang bahay na mas gusto ang layout. Baka kailangan munang balikan ang timing ng cash out. Parehong mas madaling pag-usapan kapag may breakdown kayong pareho nang naiintindihan.</p>" +
        "<p>Yung highlighter mo, may malinaw nang gamit: markahan kung ano ang kailangang maipaliwanag bago ninyo sabihing pasok sa plano.</p>" +
        "<p><strong>💬 Sa dalawang quotation mo, aling payment stage ang pinakamahirap ipagkumpara? I-reply ang concern; puwede mong isama ang quotes kung gusto mo.</strong></p>"
    },
    {
      subject: "🚗 Ang dali noong viewing. Bakit iba ang tanong mo ngayong Lunes?",
      angle: "Lifestyle and location",
      body:
        "<p><strong>📍 Balikan ang location gamit ang araw na may pasok, hatid, at hinahabol na oras.</strong></p>" +
        "<p>Linggo nang puntahan ninyo ang property. Hindi kailangang magmadali. Nakakain muna kayo, nakapagpa-gas, at nakarating na may oras pang tumingin sa paligid bago ang viewing.</p>" +
        "<p>“Okay pala ang biyahe,” sabi mo habang pauwi. “Parang kaya naman.”</p>" +
        "<p>Ipinakita mo pa sa kapatid mo ang mga kuha sa loob. May nakita ka nang puwesto para sa gamit ninyo, at gusto ng kasama mo ang pagkakaayos ng mga kuwarto.</p>" +
        "<p>Lunes ng umaga, nasa gate ka ng school. Kabababa lang ng anak mo nang tumingin ka sa oras at sa susunod mong sasakyan.</p>" +
        "<p>Doon mo naisip: mula sa property na pinuntahan ninyo, paano ang school drop-off bago ka pumasok sa trabaho?</p>" +
        "<p>Noong Linggo, diretso lang kayo. Ngayon, may baon kang hawak, may oras ng school na kailangang sundin, at may attendance sa opisina. Yung kasama mo naman, iba ang oras ng uwi at hindi laging may dalang sasakyan.</p>" +
        "<p>Nag-message ka: “Nasubukan ba natin yung route kapag weekday?”</p>" +
        "<p>“Hindi pa. Pero gusto ko pa rin yung bahay.”</p>" +
        "<p>Gusto mo rin. Kaya nga gusto mong masuri nang maayos ang biyahe. Ayaw mong mawala ang saya ng pag-uwi dahil may bahagi pala ng araw na hindi ninyo naisaalang-alang.</p>" +
        "<p>Hindi nasayang ang weekend visit. Nakita ninyo ang property at may mga nagustuhan kayo. May isa pang bahagi ng evaluation na kailangang idagdag: kung paano gagana ang location kapag normal na ang schedule ninyo.</p>" +
        "<p><strong>🧭 Ihiwalay ang viewing trip sa regular na weekday routine.</strong></p>" +
        "<p>Dalhin ninyo ang weekday routine na iyon sa usapan sa assigned Inner SPARC Realty Corporation agent. Mula sa school drop-off hanggang sa work destination, puwede ninyong tukuyin kung anong access details ang available at ano pa ang dapat i-check.</p>" +
        "<p>The same address can mean different routines for different family members.</p>" +
        "<p>🏫 <strong>Morning sequence:</strong> Mula bahay, saan unang pupunta? Puwedeng ilatag ang school drop-off at kasunod na work destination para makita kung aling bahagi ng ruta ang kailangang i-check.</p>" +
        "<p>🚏 <strong>Transport options:</strong> Kung may nagko-commute, isama ang sakayan, transfers, hintayan, at huling lakad. Puwedeng tukuyin ng agent ang available access details at ang mga tanong na kailangan pang i-verify sa actual schedule.</p>" +
        "<p>🕒 <strong>Uwi ng bawat isa:</strong> Magkaiba ba ang shift ninyo? Mahalaga ring subukan ang rutang gagamitin ng taong pinakamahuhuling umuwi, kasama ang transport availability sa oras na iyon.</p>" +
        "<p>📌 <strong>Actual check:</strong> Travel times and transport conditions need checking on the relevant day and hour. Mas may pakinabang ang sarili ninyong weekday trial kaysa gawing fixed expectation ang naging biyahe noong Linggo.</p>" +
        "<p>Pagbalik ninyo sa photos, puwede nang may katabing route notes. Alam ninyo kung ano ang gusto sa bahay at kung ano pa ang kailangang subukan sa location.</p>" +
        "<p>Mas konkreto na ang susunod na usapan: “Ito ang biyahe na dapat nating maintindihan bago natin masabing bagay sa araw-araw.”</p>" +
        "<p><strong>💬 Anong weekday trip ang hindi naisama sa viewing ninyo? Ikuwento mo sa reply ang biyaheng gusto mong balikan sa location review.</strong></p>"
    },
    {
      subject: "📅 Kaya ang monthly. Bakit alanganin ang linggo bago payday?",
      angle: "Payment-term awareness",
      body:
        "<p><strong>🗓️ May sariling bigat ang petsa kahit komportable ka sa amount.</strong></p>" +
        "<p>Payday. Binuksan mo ang banking app at inilista ang bills bago ka mag-transfer sa household account. May nakabukod ka nang balak na halaga para sa property na pinag-aaralan ninyo.</p>" +
        "<p>“Kaya ko itong itabi kada buwan,” sabi mo sa kasama mo. “Sinubukan ko na sa budget natin.”</p>" +
        "<p>Kinuha mo ang payment schedule na pinadala at nilagay sa calendar ang unang due date.</p>" +
        "<p>Huminto ka. Mas maaga iyon kaysa sa karaniwang pasok ng sahod mo.</p>" +
        "<p>“Akala ko pagkatapos ng payday ang simula.”</p>" +
        "<p>“Yan ba yung unang installment, o ibang payment pa?” tanong niya.</p>" +
        "<p>Binalikan mo ang computation. May unang bayad, may installment period, at may susunod na stage na hindi mo pa masyadong nababasa. Kanina, iisang monthly amount lang ang nasa isip mo.</p>" +
        "<p>Ngayon, ang iniisip mo ay yung pagitan ng due date at sweldo. May renta at utility bills pa sa linggong iyon. Kung hindi mo mapaghahandaan ang simula, puwedeng maging mahirap ang unang bayad kahit kasya ang amount sa kabuuang buwan.</p>" +
        "<p>Nakakainis nang kaunti dahil nag-effort ka nang mag-budget. Parang may isa pang layer na hindi mo nakita. Pero mabuting napansin mo habang pinag-aaralan pa lang ang terms.</p>" +
        "<p>May kaibahan ang kayang maglaan ng halaga kada buwan at ang may perang nakahanda sa mismong petsang kailangan ito.</p>" +
        "<p><strong>📝 Ilagay sa calendar ang buong payment sequence.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng daanan ninyo ng assigned agent ang applicable schedule para sa exact option na gusto ninyo. Ang unang pakay ay maintindihan ang terms na available, kasama ang dates na kailangan pang kumpirmahin.</p>" +
        "<p>Knowing the sequence helps you plan the preparation before each stage.</p>" +
        "<p>📍 <strong>Starting point:</strong> Ano ang unang due, at ano ang pinagbabasehan ng petsa? Puwedeng linawin kung aling payment ang mauuna at anong written terms ang applicable sa computation ninyo.</p>" +
        "<p>🔄 <strong>Following installments:</strong> Pareho ba ang due date sa susunod na mga bayad? May kasabay bang ibang applicable charges? Kapag nakaayos ang schedule, mas malinaw kung kailan kailangang available ang funds.</p>" +
        "<p>🏦 <strong>Later payment stages:</strong> Kung may financing phase, itanong ang transition at kung aling figures ang estimates o dependent sa terms at approval. Hindi kailangang ipagpalagay na pareho ang amount at timing hanggang dulo.</p>" +
        "<p>❓ <strong>Questions about flexibility:</strong> Kung may concern sa schedule, puwedeng itanong kung may applicable alternatives. Kailangan munang makumpirma ang sagot; huwag ibase ang budget sa inaakalang puwedeng ilipat na due date.</p>" +
        "<p>Pagkatapos malinawan sa property schedule, kayo naman ang magtatabi nito sa payday at personal bills. Mas makikita ninyo kung may gap na kailangang paghandaan bago magsimula at kung komportable kayo sa preparation na iyon.</p>" +
        "<p>Baka may isang date lang na mali ang basa mo. Baka kailangan mo ng mas mahabang paghahanda. Mahalaga ang parehong sagot bago kayo gumawa ng susunod na plano.</p>" +
        "<p>Sa susunod na payday, may mas maayos ka nang notes kaysa isang amount lang na nakabilog sa papel.</p>" +
        "<p><strong>💬 Aling due date o payment transition ang hindi tugma sa pagkaintindi mo? Ituro sa reply ang linyang gusto mong linawin muna.</strong></p>"
    },
    {
      subject: "🪑 Kasya ang aparador. Paano kapag bubuksan mo na?",
      angle: "Lifestyle fit",
      body:
        "<p><strong>📐 Tingnan ang room habang ginagamit ang mga gamit na dadalhin ninyo.</strong></p>" +
        "<p>May tape measure sa ibabaw ng kama at bukas sa phone ang floor plan. Sinusukat ninyo ang aparador na balak dalhin kung matuloy ang paglipat.</p>" +
        "<p>“Pasok naman,” sabi mo, habang sinusulat ang lapad sa notebook.</p>" +
        "<p>Gumaan ang pakiramdam mo. Matibay pa ang aparador, at ayaw mo sanang maglaan ulit ng budget para palitan iyon.</p>" +
        "<p>Iginuhit mo sa papel ang puwesto nito sa room. Sa kabilang side ang kama. Sa tabi naman ang maliit na desk na gamit ng anak mo.</p>" +
        "<p>Lumapit siya at tumingin sa drawing. “Dito po ako uupo?”</p>" +
        "<p>“Oo, dito.”</p>" +
        "<p>Hinila niya ang totoong upuan sa kasalukuyang desk. “Eh paano kung kukuha ka ng damit habang may assignment ako?”</p>" +
        "<p>Doon ninyo sinubukang buksan nang buo ang aparador. May kailangang umurong. May drawer na hindi mahila dahil nasa likod ang upuan.</p>" +
        "<p>Binalikan mo ang sketch. Kasya ang lapad ng bawat furniture, pero hindi mo pa naisama ang galaw ng taong gumagamit.</p>" +
        "<p>May kurot ng panghihinayang. Naiimagine mo na ang ayos ng bagong room, at gusto mong mag-work iyon gamit ang meron na kayo. Ayaw mo lang mapunta ulit sa setup na kailangang may tumayo sa bawat may kukunin.</p>" +
        "<p>Mas maagang makita ang concern, mas may pagkakataong pag-aralan ang ibang arrangement bago kayo magpasya kung bagay ang layout.</p>" +
        "<p><strong>🏠 Isama sa drawing ang pagbukas, paghila, at pagdaan.</strong></p>" +
        "<p>Yung sketch at measurements ninyo ang puwedeng ipakita sa assigned Inner SPARC Realty Corporation agent. Magagamit ang available layout information para makita kung aling sukat ang malinaw na at kung saan kailangan pa ng confirmation.</p>" +
        "<p>Furniture size is one part of the review; usable space needs attention, too.</p>" +
        "<p>🚪 <strong>Doors and cabinets:</strong> Saan nakaharap ang bukasan? Puwedeng markahan ang direksiyon ng door at cabinet doors para makita kung may magkakasabay na galaw na kailangang suriin.</p>" +
        "<p>🪑 <strong>Chair clearance:</strong> Isama ang puwang kapag may nakaupo at kapag tumatayo siya. Mahalaga iyon sa desk o dining area na ginagamit habang may ibang kailangang dumaan.</p>" +
        "<p>🚶 <strong>Regular walkways:</strong> Sundan ang taong papunta sa banyo, kukuha ng damit, o maglalabas ng gamit. Mas madaling makita ang tanong kapag may familiar na routine sa floor plan.</p>" +
        "<p>📏 <strong>Measurements to confirm:</strong> Kung kulang ang room dimensions o hindi malinaw ang actual clearance, puwedeng gawing specific na viewing question iyon. Photos and drawings alone may not settle whether your arrangement works.</p>" +
        "<p>Puwede ninyong subukan ang ibang orientation sa sketch. Kung may space pa rin na hindi malinaw, mas may dahilan na kayong itanong o sukatin ang mismong bahagi kaysa tantiyahin lang.</p>" +
        "<p>Baka mailipat ang desk. Baka may ibang room na mas angkop. Baka kailangan palang timbangin ang ibang layout bago ninyo sabihing ito ang para sa inyo.</p>" +
        "<p>Yung tape measure sa kama, may naitulong na lampas sa paglista ng lapad. May malinaw na kayong gustong malaman tungkol sa araw-araw na paggamit ng room.</p>" +
        "<p><strong>💬 Anong gamit sa layout na gusto mo ang kailangan pang subukan kapag bukas o ginagamit na? I-reply ang furniture at clearance na concern ninyo.</strong></p>"
    },
    {
      subject: "📝 Pagkatapos ng viewing, saka mo naalala ang tanong.",
      angle: "Decision checklist",
      body:
        "<p><strong>💬 Sa susunod na property conversation, ihanda ang sagot na kailangan ninyo sa bahay.</strong></p>" +
        "<p>Nakapauwi na kayo mula sa viewing. Inilagay mo sa mesa ang brochure at ipinakita sa asawa mong hindi nakasama ang mga video sa phone.</p>" +
        "<p>“Ito yung kitchen. Tapos dito yung daan papunta sa likod.”</p>" +
        "<p>Pinanood niya hanggang dulo. “Okay ah. Tinanong mo kung kailan puwedeng gamitin ang unit?”</p>" +
        "<p>Napahinto ka sa pag-swipe.</p>" +
        "<p>Iyon nga pala ang gusto ninyong linawin bago ang viewing. May plano kayong tapusin muna ang kasalukuyang lease, at malaking bagay sa usapan ang applicable turnover timeline at conditions.</p>" +
        "<p>Naalala mo ang tanong habang papunta, pero pagdating doon, may ipinakitang room, may napansing bintana, at may paliwanag tungkol sa layout. Sumunod ka sa flow ng usapan hanggang sa magpaalam kayo.</p>" +
        "<p>“Hindi ko pala naitanong,” sagot mo. “Ang dami kasi nating tiningnan.”</p>" +
        "<p>Hindi ka naman umuwing walang natutunan. Mas malinaw na sa iyo ang bahay. Pero yung sagot na kailangan para sa plano ninyo, naiwan pa rin.</p>" +
        "<p>May konting inis sa sarili. Naglaan ka ng oras, may pamasahe o gasolina, at gusto mo sanang sulit ang pagpunta. Ayaw mo ring mali ang maipangako sa asawa mo dahil may naalala ka lang na parang nabanggit.</p>" +
        "<p>Sa ganitong usapan, madaling mapunta sa details na nasa harap mo. Kailangan minsan ng maliit na reminder para hindi matabunan ang tanong na may pinakamalaking epekto sa next step ninyo.</p>" +
        "<p><strong>📌 Gumawa ng maikling agenda bago ang susunod na call o visit.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwede mong ibigay sa assigned agent ang specific concerns bago kayo mag-usap ulit. Makakatulong iyon para malaman kung anong reference o confirmation ang kailangang ihanda.</p>" +
        "<p>Three focused questions can make a short conversation more useful.</p>" +
        "<p>🗓️ <strong>Tanong na may epekto sa plano:</strong> Kung timing ang concern, aling date, condition, o step ang kailangang maintindihan? Puwedeng linawin ang available information at tukuyin kung saan kailangan pa ng confirmation.</p>" +
        "<p>💰 <strong>Tanong na may epekto sa budget:</strong> Aling payment o charge ang hindi ninyo maipaliwanag sa bahay? Isama ang quote reference para iisang computation ang pinanggagalingan ng sagot.</p>" +
        "<p>🏠 <strong>Tanong na kailangang makita:</strong> May layout concern bang mas madaling suriin sa actual unit o relevant viewing reference? Sabihin kung anong bahagi ang gusto ninyong balikan at bakit mahalaga iyon.</p>" +
        "<p>📝 <strong>Record ng usapan:</strong> Puwedeng humingi ng relevant written details o follow-up para may mabasa rin ang hindi nakasama. Markahan kung alin ang nasagot at alin ang pending, kasama ang specific option na tinutukoy.</p>" +
        "<p>Hindi kailangang punuin ng tanong ang bawat minuto. Mas magaan kung malinaw ang ilang bagay na gusto mong maiuwi mula sa usapan.</p>" +
        "<p>Maaari mong ilagay ang checklist sa unang note sa phone, katabi ng brochure photo. Sa susunod na may magtanong sa bahay, may sagot ka nang puwedeng ipakita o malinaw na follow-up na hinihintay.</p>" +
        "<p>Mas may saysay ang mga kuha mong video kapag kasama ang impormasyong kailangan ninyo para pag-isipan ang susunod na hakbang.</p>" +
        "<p><strong>💬 Ano ang tanong na naiwan pagkatapos ng huli mong call o viewing? I-reply iyon para magawa nating malinaw na agenda sa susunod na usapan.</strong></p>"
    },
    {
      subject: "⚖️ Mas malapit ang isa. Mas bagay ang layout ng kabila.",
      angle: "Practical comparison",
      body:
        "<p><strong>🏡 Paano ninyo titimbangin ang dalawang bahay na magkaiba ang naitutulong?</strong></p>" +
        "<p>Magkatabi ang notes ninyo para sa dalawang property. Sa unang page, may malaking bilog sa location. Sa pangalawa, may arrow sa room na puwedeng gamiting work area.</p>" +
        "<p>“Dito sa una, mas maikli ang biyahe ko,” sabi mo.</p>" +
        "<p>“Oo,” sagot ng kasama mo. “Pero dito sa pangalawa, hindi na kailangang sa bedroom ang calls ko.”</p>" +
        "<p>Pareho na ninyong nakita ang available layouts at humingi na rin kayo ng quotations. Hindi na kayo basta nangongolekta ng posts. May dalawang options talagang gusto ninyong seryosong pag-aralan.</p>" +
        "<p>Ang mahirap, may malinaw na dahilan para sa bawat isa.</p>" +
        "<p>Noong Martes, pagod ka sa uwi at unang property ang gusto mong balikan. Noong Huwebes, may online meeting ang kasama mo habang may kailangang magpahinga sa kuwarto. Biglang mas mahalaga sa iyo yung layout sa pangalawa.</p>" +
        "<p>“Parang pabago-bago tayo,” sabi mo.</p>" +
        "<p>“Depende sa nangyari sa araw natin.”</p>" +
        "<p>Doon ninyo napansing bawat bahay ay may sagot sa ibang concern. Kaya mahirap pumili gamit ang kung ano lang ang pinakanakakapagod ngayong gabi.</p>" +
        "<p>Ayaw mong mabawasan ang biyahe mo kapalit ng hirap niya sa bahay. Ayaw rin niyang piliin ang work area nang hindi napag-uusapan ang araw-araw mong travel.</p>" +
        "<p>Ang kailangan ninyong maintindihan ay kung gaano kadalas lalabas ang bawat trade-off at kung may realistic na paraan para pagaanin iyon.</p>" +
        "<p><strong>🗓️ Ilapat ang parehong linggo sa dalawang options.</strong></p>" +
        "<p>Gamitin ninyo ang weekly schedule sa review kasama ang assigned Inner SPARC Realty Corporation agent. Puwede niyang itugma ang relevant location at layout details sa routines ninyo, habang kayo ang nagtitimbang kung anong compromise ang komportable ninyong tanggapin.</p>" +
        "<p>Use the same routines to compare both homes, so each option gets a fair review.</p>" +
        "<p>🚗 <strong>Travel days:</strong> Ilang beses ka pumapasok sa isang linggo, at anong oras? Puwedeng suriin ang available access details at tukuyin ang route checks na kailangan, kasama ang actual travel time na dapat ninyong i-verify.</p>" +
        "<p>💻 <strong>Shared-space hours:</strong> Kailan may calls, pahinga, o study time na nagsasabay? Puwedeng balikan ang floor plans at relevant dimensions para masuri ang possible arrangements sa bawat bahay.</p>" +
        "<p>🔧 <strong>Workable adjustments:</strong> May alternate route bang practical? May arrangement bang gagana nang hindi kailangang may laging lumipat? Kung may adjustment na iniisip, dapat malinaw kung nasuri na o idea pa lang.</p>" +
        "<p>💰 <strong>Related costs:</strong> Kung may dagdag na transport o setup expenses, isama sa sariling notes ninyo. Puwede ring ipa-clarify ang applicable property payments para hindi magkahiwalay sa usapan ang routine at budget.</p>" +
        "<p>Pagtingin ninyo ulit sa dalawang pages, mas konkreto na ang comparison. Alam ninyo kung aling concern ang araw-araw, kung alin ang ilang beses lang, at kung ano pa ang dapat subukan.</p>" +
        "<p>May mga bagay pa ring mahirap timbangin. Pero mas madali nang marinig ang pagod ng bawat isa kapag nakalista ang totoong linggong pinagdaraanan ninyo.</p>" +
        "<p><strong>💬 Sa dalawang options mo, aling trade-off ang pinakamahirap timbangin? Ikuwento mo sa reply para iyon ang tutukan sa review.</strong></p>"
    },
    {
      subject: "📦 Akala mo kumpleto na ang budget. Saan papasok ang paglipat?",
      angle: "Cost awareness",
      body:
        "<p><strong>🧾 Ihiwalay ang nasa property quote sa kailangan ninyong ihanda para makatira.</strong></p>" +
        "<p>May quotation ka nang may mga bilog at check marks. Na-review ninyo ang main payment figures, at mas kampante ka nang ipakita ang property plan sa pamilya.</p>" +
        "<p>Habang nagliligpit ng kusina, tinanong ng kasama mo kung madadala ang kasalukuyang cabinet.</p>" +
        "<p>“Parang hindi na,” sagot mo. “Built-in kasi ito sa inuupahan.”</p>" +
        "<p>Kumuha siya ng papel. “Sulat natin. Cabinet. Tapos sino ang maglilipat ng refrigerator?”</p>" +
        "<p>Nadagdagan ang listahan: truck para sa gamit, posibleng bagong kurtina, at mga kailangang ipaayos o ikabit depende sa actual unit. Yung perang nakatabi sa isip mo para sa unang linggo, marami na palang paggagamitan.</p>" +
        "<p>Kinuha mo ulit ang quotation. May item doon na hindi mo maalala ang paliwanag.</p>" +
        "<p>“Kasama na kaya rito yung ibang kailangan paglipat?”</p>" +
        "<p>“Alin? Yung charge sa papel o yung nasa listahan natin?”</p>" +
        "<p>Doon nagsimulang maghalo ang usapan. May property charges na kailangang malinaw ang amount at due date. May sarili naman kayong gastos para maging usable ang bahay ayon sa kailangan ninyo.</p>" +
        "<p>Hindi mo gustong maging sobrang tipid na pati mahalagang gamit ay malimutan. Ayaw mo rin namang ituring na kailangang bilhin agad ang lahat ng naisip habang excited kayo sa pag-aayos.</p>" +
        "<p>Mas nakakaalangan kapag iisang malaking total ang nasa isip mo pero hindi mo makita kung ano ang kailangang bayaran, kailan, at kanino.</p>" +
        "<p><strong>📋 Gumawa ng dalawang listahan bago mag-total.</strong></p>" +
        "<p>Yung charge na may tanong sa quotation ang puwede mong ipadaan sa assigned Inner SPARC Realty Corporation agent. Kapag malinaw na ang applicable charges at inclusions, mas madaling makitang alin ang hiwalay na gastusin ninyo sa paglipat.</p>" +
        "<p>Keep the property breakdown separate from your personal shopping and moving list.</p>" +
        "<p>🧾 <strong>Property-related amounts:</strong> Ituro ang charge na hindi malinaw. Ano ang saklaw nito, kailan due, at one-time ba o recurring ayon sa available terms? Kung kulang ang breakdown, puwedeng humingi ng relevant written explanation.</p>" +
        "<p>🏠 <strong>Actual inclusions:</strong> Bago maglista ng kailangang bilhin, alamin muna kung ano ang included sa specific option. Hindi dapat maging batayan ang furniture o finish sa photo lang kung hindi pa verified ang applicable details.</p>" +
        "<p>🚚 <strong>Personal moving costs:</strong> Kayo ang maglilista ng transport ng gamit, sariling appliances, at household items na kailangan ninyo. Puwede ninyong hingin ang actual estimates sa mga provider na pipiliin ninyo, ayon sa scope ng paglipat.</p>" +
        "<p>📆 <strong>Timing at priorities:</strong> Alin ang kailangan para makagamit agad ng bahay? Alin ang puwedeng pag-ipunan pa? Ihiwalay iyon sa property payments na may applicable due dates para makita kung saan may flexibility sa sarili ninyong plano.</p>" +
        "<p>Baka may cabinet kayong puwedeng pansamantalang palitan ng gamit na meron na. Baka may charge na kailangan muna ng paliwanag bago ninyo idagdag sa budget.</p>" +
        "<p>Kapag binalikan ninyo ang papel sa kusina, mas malinaw na ang bawat item. May hiwalay na halaga para sa property at may sariling plano para sa paglipat.</p>" +
        "<p>Mas madali nang maghanda kapag alam ninyo kung ano mismo ang pinaglalaanan.</p>" +
        "<p><strong>💬 Aling charge o move-in item ang hindi mo alam kung covered na sa quote? I-reply ang item; puwede mong isama ang quote kung handy ito.</strong></p>"
    },
    {
      subject: "🎯 Ang ganda ng napili mo. Nasagot ba ang dahilan ng paglipat?",
      angle: "Goal alignment",
      body:
        "<p><strong>🏠 Balikan ang problemang gusto ninyong gumaan bago magdagdag ng bagong favorite.</strong></p>" +
        "<p>May bagong top choice ka sa shortlist. Ilang beses mong pinanood ang video ng kitchen, lalo na yung maayos na storage at maliwanag na finish.</p>" +
        "<p>Ipinakita mo sa kapatid mo habang magkasama kayong naghihintay ng order.</p>" +
        "<p>“Ito na yung mas gusto ko ngayon,” sabi mo.</p>" +
        "<p>Pinanood niya, saka nagtanong: “Diyan ba, may mapupuwestuhan ka na kapag night shift?”</p>" +
        "<p>Napa-pause ka.</p>" +
        "<p>Iyon pala ang unang dahilan kung bakit ka nagsimulang maghanap. Sa kasalukuyang bahay, naririnig sa tulugan ang calls mo. Ilang beses mo nang hininaan ang boses, inilapit ang headset, o inilipat ang oras ng break para hindi makagising.</p>" +
        "<p>Sa bagong favorite mo, alam mo ang kulay ng cabinets. Alam mo kung saan maganda maglagay ng dining set. Pero hindi mo pa nasusuri ang magiging work setup.</p>" +
        "<p>“Hindi ko pa na-check,” sagot mo.</p>" +
        "<p>May konting hiya, kahit wala namang masama sa pagkagusto sa kitchen. Nakita mo lang kung gaano kadaling mapunta ang attention sa features na masarap tingnan kaysa sa concern na mahirap ipakita sa isang photo.</p>" +
        "<p>Ayaw mong matapos ang paglipat, saka mo marinig ulit ang mahinang katok sa gabi: “Pahinaan nang kaunti, natutulog na.”</p>" +
        "<p>Mahalaga sa iyo ang bahay na gusto mong uwian. Kasama roon ang pagkakataong gumana nang mas maayos ang ordinaryong araw ninyo.</p>" +
        "<p><strong>📝 Gawing malinaw na evaluation question ang original goal.</strong></p>" +
        "<p>Sabihin sa assigned Inner SPARC Realty Corporation agent kung anong routine ang gusto mong mapabuti. Iyon ang puwedeng guide sa pagbalik sa shortlisted properties, lalo na sa details na hindi nasasagot ng magandang photos.</p>" +
        "<p>An attractive feature can stay on your list while you check the need that started the search.</p>" +
        "<p>💻 <strong>Kung work setup ang goal:</strong> Puwedeng pag-aralan ang available layouts, possible desk positions, at separation sa sleeping areas. Ang actual noise at pakiramdam ng space ay kailangan pa ring masuri; hindi iyon masasagot ng floor plan lang.</p>" +
        "<p>🚗 <strong>Kung mas praktikal na biyahe ang goal:</strong> Puwedeng balikan ang locations ayon sa relevant work o school schedule. Ilista ang actual route checks na kailangan bago masabing nakakatulong sa oras ninyo.</p>" +
        "<p>💰 <strong>Kung mas maayos na household planning ang goal:</strong> Puwedeng linawin ang applicable payment information at itabi sa sariling budget ninyo. Mas makikita kung tugma ang option sa dahilan kung bakit gusto ninyong magbago ng setup.</p>" +
        "<p>📌 <strong>Para sa bawat shortlist entry:</strong> Isulat ang original goal, anong detail ang sumasagot dito, at ano pa ang hindi alam. Puwedeng manatili ang kitchen sa listahan ng gusto mo, habang hinihingan mo rin ng sagot ang layout.</p>" +
        "<p>Pagdating ng order ninyo, binuksan mo ang notes at nagdagdag ng isang linya sa top choice: “I-check ang puwesto ng work area kaugnay ng tulugan.”</p>" +
        "<p>May dahilan ka pa ring ma-excite. May malinaw ka na ring gustong alamin bago mo ito mas mataas i-rank kaysa sa ibang bahay.</p>" +
        "<p><strong>💬 Aling original na pangangailangan ang gusto mong gawing basehan ulit sa shortlist? Ikuwento mo sa reply.</strong></p>"
    },
    {
      subject: "🔎 “Kasama na yata.” Aling detalye ang gusto mong masigurado?",
      angle: "Building decision confidence",
      body:
        "<p><strong>📝 Mas kampante kang mag-evaluate kapag alam mo kung alin ang confirmed.</strong></p>" +
        "<p>Nasa hardware store kayo, tumitingin lang muna ng posibleng gamit para sa property na pareho ninyong nagustuhan. May nakita ang kasama mo na cabinet handle na bagay sa kitchen photo sa brochure.</p>" +
        "<p>“Ganito rin yung kasama sa unit, di ba?”</p>" +
        "<p>“Parang oo,” sagot mo.</p>" +
        "<p>Binuksan mo ang phone para hanapin ang photo. May kuha mula sa display unit, may screenshot ng listing, at may message tungkol sa property option na tinatanong ninyo.</p>" +
        "<p>Magkakahawig, pero hindi ka sigurado kung pareho ang tinutukoy ng lahat.</p>" +
        "<p>“Baka iba yung finish sa mismong unit natin?”</p>" +
        "<p>Inilapag ninyo muna ang handle.</p>" +
        "<p>Kanina, iniisip mo na kung anong kulay ang babagay. Ngayon, gusto mong malaman kung may cabinet na talagang kasama at ano ang applicable finish. May epekto iyon sa sariling budget at sa planong arrangement ninyo.</p>" +
        "<p>Maliit tingnan ang tanong sa gitna ng buong property search. Pero ayaw mong ang “yata” ang maging dahilan ng maling expectation sa bahay.</p>" +
        "<p>Hindi rin ibig sabihin na nawala ang interest mo. Gusto mo pa rin ang property. Gusto mo lang maipaliwanag sa kasama mo kung ano ang basehan ng plano ninyo at kung ano ang hindi pa puwedeng ituring na sigurado.</p>" +
        "<p>Mas madaling magpatuloy sa evaluation kapag may tamang reference kang babalikan kaysa paulit-ulit maghanap sa magkakahawig na photos.</p>" +
        "<p><strong>📌 Itugma ang tanong sa specific property option.</strong></p>" +
        "<p>Dalhin sa assigned Inner SPARC Realty Corporation agent ang photo o linyang pinanggalingan ng expectation ninyo. Mula roon, puwedeng hanapin o ipa-confirm ang written details para sa exact option na pinag-aaralan ninyo.</p>" +
        "<p>The goal is to separate documented information from assumptions and pending checks.</p>" +
        "<p>🏠 <strong>Inclusions and finishes:</strong> Ano ang nakasaad sa applicable materials? Puwedeng hingin ang relevant written specification o inclusion list at linawin kung display feature lang ang nasa photo o kasama sa option na tinutukoy.</p>" +
        "<p>📏 <strong>Dimensions:</strong> Kung may planong ilagay na appliance o cabinet, ituro ang actual measurement na kailangan. Available na ba ang sukat, o kailangan pang kumpirmahin? Mas specific iyon kaysa umasa sa itsura ng space.</p>" +
        "<p>🔎 <strong>Source and status:</strong> Puwedeng itala kung saan nanggaling ang sagot at kung para sa anong unit o model ito. Kung may magkaibang details, ipa-explain ang difference bago gamitin sa budget o layout plan.</p>" +
        "<p>👀 <strong>What a viewing can clarify:</strong> Kung texture, clearance, o actual arrangement ang concern, puwedeng pag-usapan kung anong relevant reference ang maaaring makita at kung kailangan ng specific viewing check. Alamin din kung representative o exact unit ang makikita.</p>" +
        "<p>Hindi kailangang ulitin ang buong property overview para sa isang detail. Mas makakatulong ang isang malinaw na tanong at ang reference na dapat sumagot dito.</p>" +
        "<p>Sa susunod na dumaan kayo sa hardware store, may mas maayos na kayong basehan kung may kailangan pang bilhin o paghandaan. At kung pending pa ang sagot, alam ninyong pansamantala muna ang plano.</p>" +
        "<p>Puwedeng manatili ang excitement habang maingat ninyong nililinaw ang details.</p>" +
        "<p><strong>💬 Aling detalye sa property ang hindi mo pa masabing confirmed? I-reply iyon; puwede mong isama ang photo o linya kung saan mo nakita.</strong></p>"
    },
    {
      subject: "📋 Isa lang ang libre ninyong araw. Aling bahay ang uunahin?",
      angle: "Refining the shortlist",
      body:
        "<p><strong>🗓️ Bigyan ng oras ang options na may malinaw na dahilan para balikan.</strong></p>" +
        "<p>Binuksan mo ang calendar habang tinatanong ang kasama mo kung kailan kayo parehong libre. May school activity sa Sabado at may pasok siya sa susunod na weekend.</p>" +
        "<p>Linggo ng umaga lang ang puwede ninyo ngayong linggo.</p>" +
        "<p>“Dalawa lang siguro ang kaya nating puntahan,” sabi niya. “Ayoko ring madaliin bawat tingin.”</p>" +
        "<p>Tiningnan mo ang shortlist. May apat na properties kayong interesado. Yung una, gusto ninyo ang layout pero may tanong pa sa pricing. Yung pangalawa, malinaw na ang computation pero gusto ninyong makita ang actual space.</p>" +
        "<p>May pangatlong kailangan pang i-check ang route. At may bago kang nadagdag dahil sa video, kahit hindi pa malinaw ang ilang basic details.</p>" +
        "<p>“Ito kaya muna?” tanong mo, sabay turo sa pinakabagong entry.</p>" +
        "<p>“Ano yung gusto nating malaman pagdating doon?”</p>" +
        "<p>Napatigil ka. Maganda ang video, pero wala ka pang specific na sagot.</p>" +
        "<p>Sayang ang oras ninyo kung puro bagong photos lang ang maiuuwi. Gusto mong matapos ang Linggo na mas malinaw ang pagpipilian, kasama ang pagkakataong pag-isipan ang bawat nakita.</p>" +
        "<p>May kaunting takot din na baka may magandang option kayong hindi unahin. Pero hindi naman kailangang pare-pareho ang next step ng lahat ng nasa listahan.</p>" +
        "<p>May property na kailangan muna ng written answer. May property na sapat na ang available details para malaman kung ano ang gusto ninyong suriin sa visit.</p>" +
        "<p><strong>🎯 Ipares ang bawat option sa susunod na impormasyong kailangan.</strong></p>" +
        "<p>Bago ninyo punuin ang Linggo ng visits, puwedeng daanan ng assigned Inner SPARC Realty Corporation agent ang shortlist kasama ninyo. Tukuyin kung aling option ang kailangan ninyong makita at alin ang may tanong pang puwedeng sagutin muna.</p>" +
        "<p>A shorter shortlist is useful when you can explain why each option stays.</p>" +
        "<p>✅ <strong>Relevant at sapat ang initial details:</strong> Kung tugma sa importanteng needs ninyo at may current information na, puwedeng tukuyin ang specific viewing questions. Ano ang kailangang makita na hindi masasagot ng papel o photos?</p>" +
        "<p>❓ <strong>May kailangang sagutin muna:</strong> Kung pricing, inclusion, o layout reference ang kulang, puwedeng humingi muna ng clarification. Maaaring may sagot na makakatulong sa ranking bago kayo maglaan ng oras sa pagpunta.</p>" +
        "<p>📍 <strong>May route na dapat suriin:</strong> Kung location ang malaking concern, ilista ang actual weekday check na kailangan. Ang isang weekend viewing ay hindi awtomatikong sasagot sa commute question ninyo.</p>" +
        "<p>📝 <strong>Current status at arrangements:</strong> Bago magplano ng biyahe, puwedeng ipa-check ang applicable availability, details, at possible viewing arrangement. Huwag ipagpalagay na pareho pa rin ang nasa lumang post o notes.</p>" +
        "<p>Puwede ninyong ilagay sa tabi ng bawat entry: bakit relevant, ano ang kulang, at anong next step ang makakasagot. Kung may bagong impormasyon, puwedeng magbago ang order nang malinaw ang dahilan.</p>" +
        "<p>Pagbalik mo sa calendar, mas madali nang pag-usapan kung saan ilalaan ang Linggo. May properties na uunahin at may follow-up questions para sa iba.</p>" +
        "<p>Mas may pagkakataon kayong makauwi na may useful observations at oras pang pag-usapan ang mga iyon.</p>" +
        "<p><strong>💬 Aling option sa shortlist ang hindi mo pa alam kung worth puntahan? I-reply ang concern mo tungkol dito para matukoy kung may puwedeng linawin muna.</strong></p>"
    }
  ],
  hot: [
    {
      subject: "☎️ Isang concern lang muna sa maikling tawag?",
      angle: "Direct conversation invitation",
      body:
        "<p><strong>💬 Puwedeng malinaw ang pakay bago pa magsimula ang tawag.</strong></p>" +
        "<p>Nasa labas ka ng music classroom, hinihintay matapos ang lesson ng anak mo. May ilang minuto ka bago kayo umuwi, kaya binuksan mo ang message ng agent tungkol sa property na gusto ninyong balikan.</p>" +
        "<p>May offer na mag-usap sa phone. Gusto mo sanang pumayag. May isang charge sa quotation na kailangan mong maintindihan bago ninyo pag-usapan ulit ang budget mamayang gabi.</p>" +
        "<p>Nag-type ka ng “Pwede po ngayon,” pero hindi mo muna ipinadala.</p>" +
        "<p>Naalala mo yung isang tawag noon na akala mo maikli lang. Umabot sa mahabang introduction, napunta sa ibang options, at kinailangan mong magpaalam bago makarating sa sarili mong tanong.</p>" +
        "<p>Ayaw mong maulit iyon habang naghihintay ang anak mo sa pintuan.</p>" +
        "<p>Nag-message ang asawa mo: “Na-clarify mo na yung nasa quote?”</p>" +
        "<p>“Hindi pa. Baka mamaya na lang.”</p>" +
        "<p>Pero alam mong pag-uwi, may ihahandang pagkain at may gamit pang aayusin para bukas. Yung bakanteng oras na meron ka ngayon, baka iyon na ang pinakamaluwag sa araw mo.</p>" +
        "<p>Hindi ka naman umiiwas sa pag-uusap. May property ka nang interesado ka at may specific kang gustong malaman. Ang inaalala mo ay kung magkakaroon ng puwang ang tanong mo sa oras na kaya mong ibigay.</p>" +
        "<p>Mas komportable kang tumawag kung pareho ninyong alam ang pakay at kung hanggang saan muna ang usapan.</p>" +
        "<p><strong>📌 Ibigay ang concern at available time bago ang call.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwede mong hilingin sa assigned agent ang maikling discussion tungkol sa isang detail. Sabihin kung aling property at quotation ang tinutukoy at kung gaano katagal ang kaya mong ilaan.</p>" +
        "<p>A clear agenda helps both of you use the conversation well.</p>" +
        "<p>🧾 <strong>Reference muna:</strong> Ituro ang charge, payment line, o property detail na gusto mong maintindihan. Mas madaling ihanda ang relevant information kaysa magsimula sa general overview.</p>" +
        "<p>🕒 <strong>Oras at scope:</strong> Puwede mong sabihin, “May maikling break ako; itong item lang muna ang gusto kong daanan.” Makakatulong ding banggitin kung may oras kang kailangang tumigil.</p>" +
        "<p>🔎 <strong>Answer or follow-up:</strong> Kung available na ang paliwanag, puwedeng doon mag-focus. Kung kailangan pang kumpirmahin, alamin kung anong reference o update ang hihingin para malinaw ang kasunod.</p>" +
        "<p>📝 <strong>Maiuuwi mong notes:</strong> Puwede kang humingi ng relevant written breakdown para mabasa rin ng kasama mo. May maipapakita ka sa bahay at malinaw kung alin ang pending pa.</p>" +
        "<p>Kung hindi tugma ang available time ninyo, puwedeng pag-usapan ang ibang schedule o email reply. Hindi kailangang piliting tapusin ang paliwanag habang nagmamadali ka na.</p>" +
        "<p>Paglabas ng anak mo sa classroom, puwede mong ibalik ang phone sa bag nang alam kung nasagot na ang concern o kung anong update ang hinihintay.</p>" +
        "<p>May saysay ang maikling pag-uusap kapag nakatutok ito sa kailangan mo ngayon.</p>" +
        "<p><strong>💬 Mag-reply ng isang concern na gusto mong daanan sa short call. Kung may convenient na oras ka na, puwede mong isama para ma-check ang schedule.</strong></p>"
    },
    {
      subject: "❓ Gusto ninyo ang bahay. Aling sagot ang kailangan bago ang next step?",
      angle: "Final questions",
      body:
        "<p><strong>🐾 May mga tanong na maliit sa checklist pero malaki sa buhay ninyo.</strong></p>" +
        "<p>Nilalagyan mo ng pagkain ang alaga ninyong aso nang lumapit ang anak mo, hawak ang photo ng property na ilang beses na ninyong pinag-usapan.</p>" +
        "<p>“Dito po ba siya puwedeng kasama natin?”</p>" +
        "<p>“Siyempre,” sagot mo agad. Tapos napaisip ka.</p>" +
        "<p>Na-review na ninyo ang layout. May quotation na rin. Pero hindi mo pa pala naitanong ang applicable rules tungkol sa pets para sa mismong option na gusto ninyo.</p>" +
        "<p>Kinuha mo ang notebook. May dalawa ka pang tanong na nakaabang: paano ang parking arrangement, at ano ang dapat malaman tungkol sa access ng bisita?</p>" +
        "<p>Hindi mahaba ang listahan, pero hindi rin puwedeng hulaan ang mga sagot.</p>" +
        "<p>“Akala ko okay na tayo rito,” sabi ng asawa mo nang makita ang notes.</p>" +
        "<p>“Gusto ko pa rin. May kailangan lang akong siguraduhin.”</p>" +
        "<p>Minsan, nakakaalangan magtanong ulit kapag marami nang napag-usapan. Baka isipin mong dapat alam mo na iyon. Baka pakiramdam mo, bawat follow-up ay parang pag-atras sa interest na ipinakita mo.</p>" +
        "<p>Pero may mga detail na saka mo lang nakikitang mahalaga kapag iniimagine mo na ang totoong pagtirang kasama ang buong pamilya.</p>" +
        "<p>Yung tanong ng anak mo, may taong naghihintay ng maayos na sagot. Gusto mong may basehan bago ka mangako kung paano magiging buhay ninyo roon.</p>" +
        "<p><strong>📝 Unahin ang tanong na may pinakamalaking epekto sa plano.</strong></p>" +
        "<p>Ipa-clarify sa assigned Inner SPARC Realty Corporation agent ang mga tanong na natitira para sa exact property na gusto ninyo. Kung may isang detail na may malaking epekto sa pamilya, sabihin kung bakit iyon ang gusto mong unahin.</p>" +
        "<p>One specific question can help you decide what kind of next step makes sense.</p>" +
        "<p>📌 <strong>Tamang option:</strong> Isama ang unit o property reference. May mga applicable rules at arrangements na kailangang i-check para sa mismong option, kaya mas mabuting malinaw ang tinutukoy.</p>" +
        "<p>📋 <strong>Relevant written details:</strong> Kung policy o usage rule ang concern, puwedeng hingin ang applicable reference at ipa-explain ang hindi malinaw. Kung may condition o restriction, kasama dapat iyon sa sagot.</p>" +
        "<p>🔎 <strong>Status ng clarification:</strong> Confirmed na ba, o kailangan pang itanong sa relevant source? Puwedeng manatiling open ang concern habang hinihintay ang tamang paliwanag kaysa punan ito ng assumption.</p>" +
        "<p>➡️ <strong>What the answer changes:</strong> Kung masagot ang main question, ano ang gusto mong gawin pagkatapos? Baka balikan ang property, mag-request ng ibang detail, o suriin kung tugma pa rin ito sa pamilya.</p>" +
        "<p>Puwede mong ipadala ang buong maikling listahan, pero sabihin kung alin ang pinakamahalaga. Mas madaling malaman kung saan muna dapat tumutok ang follow-up.</p>" +
        "<p>Pagkatapos mong pakainin ang aso, may mas maayos ka nang sagot sa anak mo: “Itatanong natin para alam natin ang applicable rules.”</p>" +
        "<p>Hindi pa iyon final na desisyon. Isa iyong malinaw na hakbang para alagaan ang planong binubuo ninyo.</p>" +
        "<p><strong>💬 I-send ang pinakamahalagang tanong na natitira para maipa-clarify natin. Puwede mong isama ang property reference kung handy ito.</strong></p>"
    },
    {
      subject: "💸 “Magkano ang ihahanda?” Aling amount ang para sa next stage?",
      angle: "Payment readiness",
      body:
        "<p><strong>🧾 Bago maglaan ng pera, linawin ang breakdown at kung para saang hakbang ito.</strong></p>" +
        "<p>May bukas na spreadsheet sa laptop mo. Nilagyan mo ng sariling column ang perang balak ninyong ihanda kung magpapatuloy kayo sa property na gusto ninyo.</p>" +
        "<p>“Ito ba yung kailangan sa susunod?” tanong ng asawa mo, sabay turo sa amount na kinopya mo mula sa computation.</p>" +
        "<p>“Ang pagkaintindi ko, oo.”</p>" +
        "<p>Binuksan mo ulit ang attachment. May figure sa unang page, may ibang amount sa schedule, at may note tungkol sa terms sa ibaba.</p>" +
        "<p>Nang isa-isahin mo, hindi ka na sigurado kung total na ng next stage ang nailagay mo o isang bahagi lang nito.</p>" +
        "<p>“Baka may kasunod pa sa parehong period,” sabi mo.</p>" +
        "<p>Inusog niya ang laptop. “Linawin muna natin bago natin sabihing ito na yung ihahanda.”</p>" +
        "<p>Kanina, masaya kang may konkretong number na kayong pinag-uusapan. Ngayon, may kaba na baka magkulang ang preparation dahil mali ang pagkakabasa mo sa payment sequence.</p>" +
        "<p>Ayaw mong kumuha ng pera mula sa ibang household allocation nang hindi malinaw kung kailangan na talaga. Gusto mo ring malaman kung anong commitment o terms ang kasama sa stage na iyon bago ninyo ito pagdesisyunan.</p>" +
        "<p>May halaga ang pagiging handa. Mas magiging maayos ang paghahanda kapag alam ninyo ang exact purpose, amount, at applicable timing ng babayaran.</p>" +
        "<p><strong>🔎 Humingi ng breakdown para sa hakbang na pinag-iisipan ninyo ngayon.</strong></p>" +
        "<p>Hilingin sa assigned Inner SPARC Realty Corporation agent na daanan ang current computation para sa stage na pinag-iisipan ninyo. Mas madaling mag-focus sa exact amounts at terms kapag malinaw kung anong hakbang ang gusto ninyong paghandaan.</p>" +
        "<p>You can review the payment information before deciding whether to proceed.</p>" +
        "<p>💰 <strong>Amount and purpose:</strong> Ano ang saklaw ng bawat line? Puwedeng ipa-explain kung alin ang bahagi ng applicable stage at kung may hiwalay na charges na dapat isama sa preparation.</p>" +
        "<p>📆 <strong>Timing and sequence:</strong> Kailan nagiging due ang amount, at may kasunod bang payment sa parehong period? Mas madaling ilagay sa sariling budget kapag malinaw kung anong event o step ang pinagbabasehan ng petsa.</p>" +
        "<p>📄 <strong>Applicable terms:</strong> Anong written conditions ang dapat ninyong basahin? Kung may crediting, refund, o cancellation terms na relevant sa payment na tinatanong, humingi ng applicable reference at clarification sa halip na mag-assume.</p>" +
        "<p>🏦 <strong>Estimates and dependencies:</strong> Kung may figures na nakadepende sa financing terms o approval, dapat malinaw kung alin ang sample pa lang at ano ang kailangang makumpirma bago gamitin bilang final expectation.</p>" +
        "<p>Puwede mong ipaayos ang paliwanag sa pagkakasunod ng stages at humingi ng relevant written computation. May reference kayong pareho nang mababasa sa bahay.</p>" +
        "<p>Sa spreadsheet, puwede mo munang markahan na “for clarification” ang kinopyang amount. Kapag malinaw na ang sagot, saka ninyo maitutugma ang tamang preparation sa household plan.</p>" +
        "<p>Mas kampante kang pag-usapan ang next step kapag naiintindihan mo kung saan mapupunta ang perang pinaglalaanan ninyo.</p>" +
        "<p><strong>💬 I-reply ang payment line na gusto mong ipa-review para sa next stage. Puwede mong i-attach ang computation para malinaw ang reference.</strong></p>"
    },
    {
      subject: "📸 Naka-save pa ang listing. Available pa kaya ang unit?",
      angle: "Availability inquiry",
      body:
        "<p><strong>📍 Ipa-check ang mismong option bago buuin ang plano sa paligid nito.</strong></p>" +
        "<p>Nag-message ang kapatid mong sasama sana sa pagtingin ng property: “Pwede ako next week. Ito pa rin ba yung gusto ninyong puntahan?”</p>" +
        "<p>Kasama ang lumang link na ipinadala mo sa kanya.</p>" +
        "<p>Binuksan mo iyon. Naalala mo agad ang unit na nakakuha ng interest mo. May particular kang nagustuhan sa posisyon nito sa ipinakitang plan, at iyon ang dahilan kung bakit mo ito ibinukod sa ibang options.</p>" +
        "<p>“Oo, yan,” mabilis mong sagot.</p>" +
        "<p>Pero bago mo i-send, napansin mo ang date ng post.</p>" +
        "<p>May bagong listing din sa page na pareho ang exterior photo. Iba naman ang unit reference, at hindi mo alam kung applicable pa ang dating computation sa naka-save mong option.</p>" +
        "<p>Tinanggal mo muna ang sagot. “Ipa-check ko kung ito pa rin ang current.”</p>" +
        "<p>May konting panghihinayang kahit wala ka pang alam na nagbago. Naiimagine mo na ang pagpunta kasama ang kapatid mo at ang susunod na pag-uusap sa pamilya.</p>" +
        "<p>Ayaw mo lang maglaan ng schedule at maghanda gamit ang details na baka para sa ibang option na pala.</p>" +
        "<p>Puwedeng pareho ang model sa larawan pero magkaiba ang unit, location sa project, applicable price, o status. Yung reference na mahalaga sa iyo, kailangang maitugma sa kasalukuyang information.</p>" +
        "<p><strong>🔎 Simulan sa current status ng specific unit o option.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwede mong hilingin sa assigned agent na i-check ang saved listing at applicable details. Ipadala ang link, screenshot, o unit reference para malinaw kung aling option ang gusto mong balikan.</p>" +
        "<p>A current update can tell you what is worth planning around now.</p>" +
        "<p>📌 <strong>Exact reference:</strong> Kung may model name, unit identifier, o date sa post, isama iyon. Kung larawan lang ang hawak mo, sabihin kung anong detail ang dahilan kung bakit iyon ang napili mong itanong.</p>" +
        "<p>🏠 <strong>Current status:</strong> Available pa ba ang specific option ayon sa pinakahuling confirmation? Puwedeng ipa-check ang status bago ka umasa na maaari pa itong i-view o pag-aralan sa dating terms.</p>" +
        "<p>🧾 <strong>Applicable information:</strong> Kung may current option, puwedeng humingi ng updated pricing, layout, at relevant details para iisang reference ang gamit ninyo. Alamin kung may nagbago mula sa dating post.</p>" +
        "<p>🗂️ <strong>If the option has changed:</strong> Sabihin kung anong feature o position ang mahalaga sa iyo. Puwedeng itanong kung may ibang relevant options na maaaring suriin, subject sa current availability at details.</p>" +
        "<p>Kapag may status update na, puwede mong itanong kung anong formal steps at terms ang applicable kung gusto mong magpatuloy. Ang pag-inquire ay hindi nangangahulugang may unit nang nakalaan sa iyo.</p>" +
        "<p>Sa reply mo sa kapatid mo, mas malinaw na ang gusto mong gawin: “Ipa-confirm muna natin yung reference, saka tayo mag-ayos ng schedule.”</p>" +
        "<p>May direksiyon pa rin ang interest ninyo habang maingat ninyong tinitingnan kung ano ang current.</p>" +
        "<p><strong>💬 I-send ang saved listing na gusto mong ipa-check ang current availability. Link, screenshot, o unit reference lang muna ang puwedeng simula.</strong></p>"
    },
    {
      subject: "📂 May checklist ka na. Para ba iyon sa sitwasyon mo?",
      angle: "Requirements preparation",
      body:
        "<p><strong>📝 Alamin muna ang applicable requirements bago ubusin ang libreng araw sa pagkuha ng records.</strong></p>" +
        "<p>Nasa print shop ka para magpa-photocopy ng ilang personal papers. Naisip mong isabay na ang mga maaaring kailanganin sa property application na pinag-uusapan ninyo.</p>" +
        "<p>Binuksan mo ang checklist na ipinasa ng kaibigan mo. May isa ka pang screenshot mula sa dati niyang application.</p>" +
        "<p>“Ilang sets po?” tanong ng staff.</p>" +
        "<p>“Sandali lang po.”</p>" +
        "<p>Nag-scroll ka pababa. Hindi mo alam kung pareho ang property process na dinaanan ng kaibigan mo at ang option na gusto mong itanong ngayon.</p>" +
        "<p>May negosyo ka, samantalang employed siya. May financing route din siyang nabanggit na hindi pa ninyo napipiling sundin. Yung isang document sa listahan, kailangan mo pang maglaan ng araw para makuha.</p>" +
        "<p>Tinawagan mo ang asawa mo. “Ihanda ko na kaya lahat para isang lakaran na lang?”</p>" +
        "<p>“Baka may hindi para sa atin. Kunin muna natin yung tamang list.”</p>" +
        "<p>Gusto mo lang namang maging maagap. Matagal mo nang iniisip ang hakbang na ito, at masarap sa pakiramdam na may folder ka nang inaayos para sa pamilya.</p>" +
        "<p>Pero nakakapagod kung may lakad kang gagawin na hindi pa kailangan, tapos saka malalaman na may mas relevant palang requirement na dapat unahin.</p>" +
        "<p>Mahirap ding mag-assume na ang listahang gumana sa ibang tao ay awtomatikong pareho para sa iyo.</p>" +
        "<p><strong>📋 Humingi muna ng checklist para sa option at process na pinag-aaralan mo.</strong></p>" +
        "<p>Hilingin sa assigned Inner SPARC Realty Corporation agent ang checklist na applicable sa property process at financing route na pinag-aaralan mo. Kung hindi pa malinaw ang route, sabihin iyon para malaman kung anong requirements list ang dapat munang i-check.</p>" +
        "<p>You can clarify the process before preparing or submitting personal records.</p>" +
        "<p>📌 <strong>Context ng checklist:</strong> Para saang property option at stage ang listahan? Initial inquiry, review, o formal application ba ang tinutukoy? Mas madaling malaman kung ano ang kailangang ihanda ngayon kapag malinaw ang purpose.</p>" +
        "<p>🗂️ <strong>Relevant buyer situation:</strong> Sabihin kung employed, self-employed, o may ibang arrangement na kailangang isaalang-alang. Puwedeng ipa-confirm ng agent kung aling requirements ang applicable; hindi sapat na palitan lang ang pangalan sa checklist ng kaibigan.</p>" +
        "<p>🕒 <strong>Order and validity:</strong> Aling records ang matagal makuha, at may applicable validity period ba? Puwedeng itanong kung kailan dapat kunin ang mga iyon para maayos mong mapagplanuhan ang lakad.</p>" +
        "<p>📤 <strong>Submission details:</strong> Kapag kailangan nang magsumite, alamin ang applicable recipient, channel, at format. Sa pag-request ng checklist, general context muna ang sapat na simula; hindi kailangang isabay ang personal documents para lang malaman ang listahan.</p>" +
        "<p>Hindi nangangahulugan ng approval ang pagkumpleto ng requirements. Makakatulong ang tamang listahan para mas maayos mong maintindihan ang preparation at review na applicable sa iyo.</p>" +
        "<p>Sa print shop, puwede mo munang tapusin ang talagang sadya mo. May malinaw ka nang susunod na gagawin bago bumalik para sa property papers.</p>" +
        "<p>Yung folder na ihahanda mo, mas magiging useful kung bawat laman ay may tamang purpose at timing.</p>" +
        "<p><strong>💬 Mag-reply ng “Requirements list” kung gusto mong malaman ang applicable checklist. Puwede mong idagdag kung employed o self-employed ka para may context ang request.</strong></p>"
    },
    {
      subject: "✍️ May form, review, at payment. Ano talaga ang mauuna?",
      angle: "Explaining next steps",
      body:
        "<p><strong>➡️ Mas madaling pumili ng next step kapag alam mo ang kasunod at ang kahulugan nito.</strong></p>" +
        "<p>Nakatanggap ka ng voice message tungkol sa proseso ng property na gusto ninyo. Pinakinggan mo habang naglalakad pauwi mula sa tindahan, saka pinakinggan ulit pagdating sa bahay.</p>" +
        "<p>May nabanggit na form. May review na kailangan. May payment din sa isa sa mga stages.</p>" +
        "<p>Sinabi mo sa asawa mo, “Parang may kailangan tayong sagutan.”</p>" +
        "<p>“Para saan? Inquiry pa lang ba iyon o application na?”</p>" +
        "<p>Binuksan mo ulit ang message. Naiintindihan mo ang bawat salita, pero hindi pa malinaw kung paano sila magkakaugnay.</p>" +
        "<p>“Hindi ko pa alam kung alin ang mauuna.”</p>" +
        "<p>Kumuha siya ng papel at gumawa ng tatlong kahon. Nilagyan ninyo ng “form,” “review,” at “payment,” pero hindi ninyo malagyan ng arrows nang sigurado.</p>" +
        "<p>Tungkol sa property, marami na kayong alam. Nabisita o nasuri na ninyo ang relevant details. Ang nagpapahinto ngayon ay yung uncertainty sa proseso.</p>" +
        "<p>Ayaw mong pumirma sa hindi mo pa naiintindihan. Ayaw mo ring may maling akala kung ang isang step ay request lang ng information, formal submission, o may kasamang financial commitment.</p>" +
        "<p>Mas magiging komportable kang magbigay ng sagot kung maipapaliwanag mo rin sa pamilya kung ano ang ginagawa ninyo at ano ang kailangan munang matapos bago ang kasunod.</p>" +
        "<p><strong>🗺️ Hilinging ilatag ang applicable sequence, isang stage sa bawat linya.</strong></p>" +
        "<p>Puwede mong hilingin sa assigned Inner SPARC Realty Corporation agent ang written sequence para sa option at financing route na pinag-aaralan ninyo. Mas madaling balikan ang mga hakbang kapag may malinaw na order at paliwanag sa bawat isa.</p>" +
        "<p>A process overview is more useful when it explains the purpose and conditions of each step.</p>" +
        "<p>📍 <strong>Nasaan ka ngayon?</strong> Ano na ang na-review o na-submit, at ano ang proposed next stage? Puwedeng magsimula ang paliwanag doon para hindi ka bumalik sa buong introduction.</p>" +
        "<p>📄 <strong>Ano ang purpose ng form?</strong> Sino ang tatanggap, ano ang nirerequest, at may terms bang kailangang basahin bago sagutan o pirmahan? Kung hindi malinaw ang commitment, ipa-explain muna ang applicable written details.</p>" +
        "<p>🔎 <strong>Ano ang hinihintay na review o approval?</strong> May stages bang dependent sa evaluation ng ibang party? Puwedeng linawin kung aling information ang kailangan at kung anong confirmation ang dapat hintayin; walang kailangang ipagpalagay na approved na.</p>" +
        "<p>💰 <strong>Saan applicable ang payment?</strong> Ano ang purpose, amount, timing, at relevant terms? Dapat malinaw ang mga ito bago kayo magdesisyon kung gusto ninyong gawin ang stage na may bayad.</p>" +
        "<p>📝 <strong>Ano ang matatanggap pagkatapos?</strong> Aling acknowledgment, update, o written reference ang applicable? Makakatulong iyon para alam ninyo kung paano matutukoy na tapos na ang step o may pending pa.</p>" +
        "<p>Kapag may malinaw nang sequence, puwede ninyong lagyan ng tamang arrows ang papel. Bawat kahon, may purpose at may tanong kung kailangan pa ng clarification.</p>" +
        "<p>Hindi nito kailangang madaliin ang desisyon. Binibigyan ka nito ng mas malinaw na paraan para sabihing, “Ito ang gusto kong maintindihan bago tayo magpatuloy.”</p>" +
        "<p><strong>💬 I-reply ang step na gusto mong ipa-explain bago magpatuloy. Kahit pangalan lang ng form o linyang nabanggit sa usapan ang hawak mo, puwede roong magsimula.</strong></p>"
    },
    {
      subject: "🔍 Dalawa na lang. Anong trade-off ang kailangan pang malinawan?",
      angle: "Shortlist review",
      body:
        "<p><strong>⚖️ Isang focused review para sa dalawang options na seryoso mong pinag-iisipan.</strong></p>" +
        "<p>Pinagtabi mo sa laptop ang dalawang property files. Pinalitan mo na ang folder names ng “Option A” at “Option B” para hindi kayo malito sa magkakahawig na screenshots.</p>" +
        "<p>“Kung initial cash out ang basehan, mas komportable ako sa A,” sabi ng asawa mo.</p>" +
        "<p>“Ako rin. Pero sa B, mas tugma yung room arrangement sa kailangan natin.”</p>" +
        "<p>May pareho kayong nagugustuhan. May pareho ring dahilan para hindi agad magbigay ng final preference.</p>" +
        "<p>Sa isang option, mas manageable sa pagkaintindi ninyo ang preparation para sa unang payment stage. Sa kabila, mas malinaw ang posibleng separation ng tulugan ng mga bata.</p>" +
        "<p>May notes na kayo tungkol sa location, at may ilan nang nasagot sa agent. Pero habang nagpapalitan kayo ng screenshots, may nakikitang detail ang isa na wala sa hawak ng isa.</p>" +
        "<p>“Current ba yung computation na binabasa mo?”</p>" +
        "<p>Tiningnan mo ang file name. May mas bago palang version sa kabilang folder.</p>" +
        "<p>Napabuntong-hininga ka. “Kaya pala parang hindi tayo matapos.”</p>" +
        "<p>Malapit na kayo sa mas konkretong next step, pero kailangan muna ninyong malaman kung pareho ba ang impormasyon sa final comparison.</p>" +
        "<p>Nakakapagod kapag bawat advantage ay may kasunod na “depende” na hindi pa malinaw. Gusto mong makita kung alin ang totoong trade-off at alin ang question lang na puwedeng sagutin.</p>" +
        "<p><strong>📊 Humiling ng side-by-side review ng parehong current references.</strong></p>" +
        "<p>Dalhin ang Option A at Option B sa focused review kasama ang assigned Inner SPARC Realty Corporation agent. Puwedeng ihanay ang current details at tukuyin kung aling difference ang kailangan pa ng sagot bago ninyo timbangin ang trade-off.</p>" +
        "<p>The review can help identify what is verified, what differs, and what still needs checking.</p>" +
        "<p>🧾 <strong>Payment basis:</strong> Current at comparable ba ang quotations? Puwedeng linawin ang upfront amounts, payment stages, at assumptions para malaman ninyo kung bakit magkaiba ang financial preparation.</p>" +
        "<p>🏠 <strong>Layout benefit:</strong> Aling exact dimensions o arrangement ang dahilan kung bakit mas gusto ninyo ang isang option? Puwedeng itugma sa available floor plans at markahan kung may kailangan pang makita o sukatin.</p>" +
        "<p>📍 <strong>Other practical differences:</strong> Kung may location, inclusions, o applicable rules na makakaapekto sa paggamit ninyo, isama ang relevant information sa parehong categories. Mas madaling matimbang kapag may parehong tanong ang bawat option.</p>" +
        "<p>❓ <strong>Remaining trade-off:</strong> Alin ang kaya ninyong tanggapin at alin ang wala pang sapat na sagot? Puwedeng tukuyin kung updated computation, written clarification, o focused visit ang magiging useful na next action.</p>" +
        "<p>Hindi kailangang pareho ang ranking ninyo pagkatapos ng review. Ang mahalaga, malinaw kung anong advantage ang iniingatan ng bawat isa at kung anong kapalit ang pinag-uusapan.</p>" +
        "<p>Kapag inayos ninyo ulit ang Option A at Option B folders, may isang current set na kayong babalikan. Mas kaunti ang paghahanap ng screenshot at mas marami ang oras para sa totoong usapan.</p>" +
        "<p>Puwedeng ang matapos ninyo ngayong gabi ay isang malinaw na follow-up, at may saysay na iyon sa pag-usad ng plano.</p>" +
        "<p><strong>💬 I-send ang dalawang final options para mag-request ng side-by-side review. Kung may isang trade-off kang gustong tutukan, puwede mong idagdag.</strong></p>"
    },
    {
      subject: "🗓️ May target na buwan kayo. Ano ang kailangang makumpirma bago iyon?",
      angle: "Timeline planning",
      body:
        "<p><strong>📆 Iugnay ang property timeline sa mga petsang may bigat sa pamilya.</strong></p>" +
        "<p>Nasa shared calendar ninyo ang school dates, work leave, at end date ng kasalukuyang lease. Dinagdagan mo ng isang note: “Possible move.”</p>" +
        "<p>“Dito sana,” sabi mo, sabay turo sa linggong may planned leave ang asawa mo. “Para may oras tayong mag-ayos.”</p>" +
        "<p>Tumango siya. “At hindi kasabay ng exams.”</p>" +
        "<p>Maganda ang pagkakatapat sa calendar. May ilang araw kayong parehong available, at hindi agad hahabol sa school routine.</p>" +
        "<p>Pero nang ilagay mo sa tabi ang property notes, may timeline na estimated pa lang. May requirements pang dapat i-review, at hindi mo alam kung anong conditions ang kailangang matapos bago maging available para sa occupancy ang option na pinag-aaralan ninyo.</p>" +
        "<p>“Pwede na ba tayong magplano ng movers?” tanong niya.</p>" +
        "<p>Napatingin ka sa salitang “possible.”</p>" +
        "<p>Gusto mong magkaroon na ng petsa. Nakakapagod din yung lahat ay tentative, lalo na kung kailangan ninyong makipag-coordinate sa trabaho at sa kasalukuyang inuupahan.</p>" +
        "<p>Kasabay noon, ayaw mong magbigay ng notice o gumastos sa arrangements gamit ang timeline na hindi pa pala kumpirmado.</p>" +
        "<p>May kaibahan ang petsang gusto ninyo at ang petsang may sapat nang basehan mula sa applicable property process. Kailangang mag-usap ang dalawang iyon bago ninyo itali ang ibang commitments.</p>" +
        "<p><strong>🧭 Hilinging i-map ang milestones at dependencies sa preferred timeline ninyo.</strong></p>" +
        "<p>Ilatag ang preferred timeline ninyo sa assigned Inner SPARC Realty Corporation agent para maitabi sa current milestones ng specific option. Sabihin kung may family date na mahirap baguhin para malinaw kung aling timing questions ang dapat unahin.</p>" +
        "<p>A useful timeline shows the milestones, the conditions behind them, and the updates still needed.</p>" +
        "<p>📌 <strong>Family commitments:</strong> Alin ang confirmed na sa side ninyo, gaya ng school schedule o end date ng lease? Puwedeng gamitin ang mga ito bilang context ng timing review, habang malinaw na kayo ang magpapasya sa personal arrangements.</p>" +
        "<p>📄 <strong>Process milestones:</strong> Ano ang relevant stages ng requirements, review, payments, at handover o occupancy, kung applicable? Ipa-explain ang sequence bago mag-assume na pareho ang proseso sa lahat ng options.</p>" +
        "<p>🔎 <strong>Confirmed versus estimated:</strong> Aling dates ang may applicable written confirmation, at alin ang projection pa lang? Kung may dependency sa approval, completion, o ibang conditions, dapat nakikita iyon sa notes ninyo.</p>" +
        "<p>🔄 <strong>Updates and possible gaps:</strong> Ano ang kailangang makumpirma bago kayo mag-finalize ng personal moving arrangements? Kung hindi tumugma ang estimate sa preferred week, puwedeng pag-usapan kung anong information ang kailangan para ma-assess ninyo ang alternatives.</p>" +
        "<p>Hindi kailangang gawing pangako ang target date para magkaroon ng direksiyon. Puwedeng may follow-up milestone muna na pagbabasehan ng susunod na planning conversation.</p>" +
        "<p>Sa shared calendar, puwede mong panatilihing malinaw ang label na “preferred” habang may hiwalay na notes para sa verified updates.</p>" +
        "<p>Mas maayos ninyong mapag-uusapan ang leave, school, at lease kapag alam kung aling bahagi ng property timeline ang may sagot na at alin ang hinihintay pa.</p>" +
        "<p><strong>💬 I-reply ang preferred month ninyo para makapagsimula ng timeline discussion. Kung may fixed na family date na mahalaga rito, puwede mong idagdag.</strong></p>"
    },
    {
      subject: "👀 Kabisa mo na ang photos. Kumusta kaya sa loob?",
      angle: "Viewing invitation",
      body:
        "<p><strong>🏡 May mga tanong tungkol sa bahay na mas malinaw kapag nandoon ka na.</strong></p>" +
        "<p>Nag-video call kayo ng kasama mong nasa ibang lugar. Sabay ninyong binuksan ang property folder at pinanood ulit ang walkthrough na ilang beses na ninyong nakita.</p>" +
        "<p>“Dito yung living area,” sabi mo. “Tapos ito yung room na puwedeng gamitin natin.”</p>" +
        "<p>“Sa tingin mo, kumusta kapag nakatayo ka talaga sa loob?”</p>" +
        "<p>Pinause mo ang video. Sinubukan mong i-zoom ang frame, pero mas lumabo lang ang larawan.</p>" +
        "<p>Nabasa na ninyo ang available floor plan. May idea kayo sa dimensions. Pero gusto mong maintindihan ang pakiramdam ng room, ang actual na daan mula entrance, at kung ano ang napapansin kapag normal kang gumagalaw sa space.</p>" +
        "<p>May mga bintana sa photo, pero hindi mo alam kung ano ang makikita sa labas mula sa specific option. Gusto mo ring ma-observe ang paligid sa oras ng visit, habang alam mong maaaring iba iyon sa ibang oras.</p>" +
        "<p>“Parang alam ko na yung bahay,” sabi mo. “Pero puro sa screen pa rin.”</p>" +
        "<p>Nakakatuwa na mas malinaw na ang interest ninyo. May kasamang ingat dahil ayaw mong umasa sa impression na galing lang sa camera angle.</p>" +
        "<p>May halaga ang photos at plans sa pag-aaral ng option. May halaga rin ang sariling observation kapag may tanong na tungkol na sa actual space at surroundings.</p>" +
        "<p><strong>📍 Magtanong tungkol sa viewing na may malinaw na pakay.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwede mong hilingin sa assigned agent na i-check ang possible viewing arrangements, kung available at appropriate para sa property na tinutukoy. Sabihin kung anong questions ang gusto mong masagot sa pagpunta.</p>" +
        "<p>A focused visit can add practical observations to the information you already have.</p>" +
        "<p>🏠 <strong>What you can view:</strong> Exact unit ba, model, o representative space ang maaaring makita? Mahalaga ang sagot para alam ninyo kung aling observations ang applicable at kung may differences sa option na pinag-aaralan.</p>" +
        "<p>🚶 <strong>Your specific checks:</strong> Puwede mong ilista ang paglakad sa room, pagtingin sa entrance, o relevant dimensions na gusto mong kumpirmahin. Kung may kailangang sukatin, itanong muna ang applicable viewing arrangements at dalhin ang relevant measurements.</p>" +
        "<p>👀 <strong>Conditions during the visit:</strong> I-observe ang light, sound, access, at surroundings na makikita sa oras na iyon. A single visit is a snapshot; hindi nito awtomatikong masasagot ang conditions sa lahat ng araw at oras.</p>" +
        "<p>📝 <strong>Follow-up after viewing:</strong> Itala kung ano ang nakita mismo at kung anong detail ang kailangan pa ng written confirmation. Mas malinaw ang usapan sa bahay kung hiwalay ang observation sa assumption.</p>" +
        "<p>Kung hindi available ang relevant viewing, puwedeng itanong kung anong updated materials o ibang reference ang makakatulong muna. May paraan pa ring matukoy ang susunod na kailangan ninyong alamin.</p>" +
        "<p>Sa susunod na video call ninyo, baka may sarili ka nang observations na maikukuwento, kasama ang mga tanong na hindi pa nasagot.</p>" +
        "<p>Mas may laman ang pag-uusap kapag nadagdagan ang photos ng impormasyong galing sa maingat ninyong pagtingin.</p>" +
        "<p><strong>💬 Mag-reply ng “Viewing” para mag-inquire tungkol sa possible arrangement. Puwede mong isama ang property na gusto mong makita kung may napili ka na.</strong></p>"
    },
    {
      subject: "💙 Ano na ang gusto mong ipatulong pagkatapos ng lahat ng pinag-isipan?",
      angle: "Personalized next-step invitation",
      body:
        "<p><strong>🌱 Mas malinaw na ang mahalaga sa iyo. Doon puwedeng magsimula ang susunod na hakbang.</strong></p>" +
        "<p>Nakita mo ang lumang note sa phone habang nag-aayos ng reminders. Ang title: “Bahay someday.”</p>" +
        "<p>Tatlong linya lang ang laman noong una: lugar na gusto mo, ideya ng budget, at isang link na hindi mo na maalala kung bakit mo sinave.</p>" +
        "<p>Sa ibaba, mas bago ang notes. May questions tungkol sa payments. May comments mula sa kasama mo. May property reference na ilang beses ninyong binalikan, at may option na tinanggal dahil hindi tugma sa kailangan ninyo.</p>" +
        "<p>“Ang dami na pala nating napag-usapan,” sabi mo, ipinakita ang screen.</p>" +
        "<p>“Oo,” sagot niya. “Mas alam na natin ngayon kung anong gusto nating itanong.”</p>" +
        "<p>Naalala mo yung unang panahon na halos lahat ng magandang listing ay puwedeng isama sa plano. Ngayon, mas napapansin mo kung para saang unit ang quote, kung ano ang applicable terms, at kung bakit mahalaga sa pamilya ang isang detail.</p>" +
        "<p>Hindi ibig sabihin na tapos na ang lahat. Baka may option ka nang gusto pang makita. Baka may computation na kailangang i-update. Baka nagbago ang timing dahil may ibang kailangang unahin.</p>" +
        "<p>Pero hindi na pareho ang pagtingin mo sa search. May mga dahilan ka na, may mas malinaw na tanong, at may pagkakaintindi sa kung anong information ang kailangan ninyo.</p>" +
        "<p>Minsan, mahirap lang pumili ng susunod na gagawin kapag maraming posibleng actions sa harap mo. Hindi naman kailangang sabay-sabay silang lahat.</p>" +
        "<p><strong>🤝 Piliin ang isang tulong na may pinakamalaking pakinabang sa inyo ngayon.</strong></p>" +
        "<p>Sa Inner SPARC Realty Corporation, puwedeng iayon ng assigned agent ang assistance sa specific concern mo. Ang magandang simula ay kung anong sagot o arrangement ang gusto mong maibalik sa susunod ninyong family conversation.</p>" +
        "<p>Your next step can match what you still need, wherever you are in the process.</p>" +
        "<p>🧾 <strong>Kung figures ang kulang:</strong> Puwedeng humiling ng updated quotation o focused payment breakdown para sa exact option. Sabihin kung anong amount, stage, o term ang kailangan mong maintindihan.</p>" +
        "<p>🏠 <strong>Kung actual space ang tanong:</strong> Puwedeng mag-inquire tungkol sa possible viewing arrangement at ihanda ang specific checks na gusto mong gawin, subject sa availability at applicable conditions.</p>" +
        "<p>📋 <strong>Kung process ang hindi malinaw:</strong> Puwedeng hingin ang relevant requirements o explanation ng next stage. Mas madaling malaman kung anong preparation ang may saysay kapag malinaw ang purpose at sequence.</p>" +
        "<p>📍 <strong>Kung current status o timing ang concern:</strong> Puwedeng ipa-check ang property reference at applicable updates. Kung planning pause muna ang kailangan ninyo, maaari mo ring sabihin kung anong information ang gusto mong balikan kapag mas tugma na ang timing.</p>" +
        "<p>Walang kailangang ipagpalagay na pare-pareho ang readiness ng bawat pamilya. Ang tulong na useful ngayon ay puwedeng mag-iba sa kailangan ninyo noong una kayong nagsimulang tumingin.</p>" +
        "<p>Puwede mong palitan ang title ng note kung gusto mo. O iwan pa rin ang “Bahay someday,” pero may malinaw nang linya sa ibaba: “Ito ang gusto naming ipatulong next.”</p>" +
        "<p>May halaga ang mga tanong na nilinaw ninyo at ang mga concern na pinakinggan ninyo sa isa't isa. Puwede ninyong gamitin iyon sa pagpili ng susunod na hakbang na akma sa inyo.</p>" +
        "<p><strong>💬 Ano ang ONE thing na gusto mong ipatulong next? I-reply iyon sa sarili mong salita, kasama ang property reference kung may specific ka nang gustong balikan.</strong></p>"
    }
  ]
};


// ============================================================
// TEMPLATE ACCESS
// ============================================================

/**
 * Returns one email template for a stage.
 * stage: "cold", "warm", or "hot"
 * index: 0 through 9
 */
function ne_getTemplate_(stage, index, clientName) {
  stage = String(stage || '').toLowerCase();

  var templates = NE_EMAIL_LIBRARY[stage];

  if (!templates) {
    throw new Error('Unknown nurture stage: ' + stage);
  }

  index = Number(index);

  if (!Number.isInteger(index) || index < 0 || index >= templates.length) {
    throw new Error('Template index must be between 0 and 9.');
  }

  var name = ne_escapeHtml_(clientName || 'there');
  var selected = templates[index];

  return {
    stage: stage,
    templateNumber: index + 1,
    angle: selected.angle,
    subject: selected.subject,
    greeting: 'Hi ' + name + ',',
    body: selected.body
  };
}


// Compatibility wrappers: existing test functions still work.
// These select the first template in each stage.

function ne_coldTemplate_(clientName) {
  return ne_getTemplate_('cold', 0, clientName);
}

function ne_warmTemplate_(clientName) {
  return ne_getTemplate_('warm', 0, clientName);
}

function ne_hotTemplate_(clientName) {
  return ne_getTemplate_('hot', 0, clientName);
}


// ============================================================
// SHARED BRANDED EMAIL LAYOUT
// ============================================================

function ne_buildBrandedHtml_(template, options) {
  options = options || {};
  var signatory = String(options.signatory || '').trim();
  if (!signatory || signatory.toLowerCase() === 'unassigned') {
    throw new Error('Assigned agent name is required to build a nurture email.');
  }
  var footerImageUrl = String(options.footerImageUrl || '').trim() || NE_FOOTER_URL;
  var agentFooterImage = options.agentFooterImage === true;
  var safeSubject = ne_escapeHtml_(template.subject);
  var safeGreeting = ne_escapeHtml_(template.greeting);

  var html = ''
    + '<!DOCTYPE html>'
    + '<html lang="en">'
    + '<head>'
    + '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">'
    + '<meta charset="UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1.0">'
    + '<title>' + safeSubject + '</title>'
    + '</head>'
    + '<body style="margin:0;padding:30px 10px;background:#F3F4FA;'
    + 'font-family:Arial,Helvetica,sans-serif;color:#2B2B33;">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">'
    + '<tr><td align="center">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" '
    + 'style="max-width:620px;background:#FFFFFF;border:1px solid #E0E3EE;'
    + 'border-radius:14px;overflow:hidden;">'

    // Header and logo
    + '<tr><td align="center" style="padding:28px 24px 20px;">'
    + '<img src="' + NE_LOGO_URL + '" alt="Inner SPARC Realty Corporation" '
    + 'style="display:block;width:auto;height:100px;max-width:100%;margin:0 auto 12px;">'
    + '<div style="font-size:21px;line-height:1.4;font-weight:700;color:#222689;">'
    + NE_BRAND_NAME
    + '</div>'
    + '</td></tr>'

    // Divider
    + '<tr><td style="height:3px;background:#1C7D38;font-size:0;line-height:0;">&nbsp;</td></tr>'

    // Greeting and body
    + '<tr><td style="padding:26px 30px 12px;font-size:15px;line-height:1.75;">'
    + '<p style="font-size:21px;line-height:1.4;font-weight:700;color:#1B1B22;margin:0 0 18px;">'
    + safeGreeting
    + '</p>'
    + template.body
    + '</td></tr>'

    // Standard signatory
    + '<tr><td style="padding:0 30px 26px;font-size:15px;line-height:1.75;">'
    + '<p style="margin:0 0 16px;">Warm regards,<br>'
    + '<strong>' + ne_escapeHtml_(signatory) + '</strong><br>'
    + ne_escapeHtml_(NE_SIGNOFF_MESSAGE)
    + '</p>'
    + '</td></tr>'

    // Footer image
    + '<tr><td style="border-top:1px solid #EDEDF3;padding:16px;text-align:center;">'
    + '<img src="' + ne_escapeHtml_(footerImageUrl) + '" alt="' + (agentFooterImage ? 'Your agent' : 'Inner SPARC team') + '" '
    + (agentFooterImage
      ? 'style="display:block;width:auto;max-width:180px;max-height:220px;height:auto;margin:0 auto;border:0;border-radius:8px;"'
      : 'style="display:block;width:100%;height:auto;margin:0 auto;border:0;"')
    + '>'
    + '</td></tr>'
    + '</table>'
    + '</td></tr></table>'
    + '</body></html>';

  return ne_encodeNonAsciiHtml_(html);
}


// ============================================================

// Resolve the supplied Agent Image by the assigned agent's email.
function ne_agentFooterInfo_(agentEmail) {
  var email = String(agentEmail || '').trim().toLowerCase();
  var imageUrl = NE_AGENT_FOOTER_BY_EMAIL_[email] || '';
  return { url: imageUrl || NE_FOOTER_URL, isAgentSpecific: !!imageUrl };
}

function ne_agentFooterInfoForName_(agentName) {
  var email = '';
  try {
    if (typeof getAgentAccountEmailByName_ === 'function') email = getAgentAccountEmailByName_(agentName);
  } catch (ignore) {}
  return ne_agentFooterInfo_(email);
}

// ============================================================
// SAFE TEST SENDER — ONLY SENDS TO YOUR TEST ADDRESS
// ============================================================

// Encode Unicode headers explicitly so subject emojis survive Gmail transport.
function ne_sendUtf8Email_(recipient, subject, plain, options) {
  var raw = ne_buildUtf8Message_(recipient, subject, plain, options);
  return Gmail.Users.Messages.send({ raw: raw }, 'me');
}

function ne_buildUtf8Message_(recipient, subject, plain, options) {
  var from = options.from || Session.getEffectiveUser().getEmail();
  var addresses = [recipient, from];
  if (options.replyTo) addresses.push(options.replyTo);
  if (addresses.some(function (address) { return !/^[^\s<>(),;:@]+@[^\s<>(),;:@]+$/.test(address); })) {
    throw new Error('Invalid nurture email address.');
  }
  if (options.from && GmailApp.getAliases().indexOf(from) === -1 &&
      from !== Session.getEffectiveUser().getEmail()) {
    throw new Error('Nurture sender is not a configured Gmail alias.');
  }

  function encodeHeader(value) {
    // Split by Unicode code point to keep each encoded word within the MIME limit.
    return Array.from(String(value)).reduce(function (chunks, char, index) {
      if (index % 10 === 0) chunks.push('');
      chunks[chunks.length - 1] += char;
      return chunks;
    }, []).map(function (chunk) {
      return '=?UTF-8?B?' + Utilities.base64Encode(chunk, Utilities.Charset.UTF_8) + '?=';
    }).join('\r\n ');
  }

  var boundary = 'nurture_' + Utilities.getUuid();
  var lines = [
    'To: ' + recipient,
    'From: ' + encodeHeader(options.name) + ' <' + from + '>',
    'Subject: ' + encodeHeader(subject),
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' + boundary + '"'
  ];
  if (options.replyTo) lines.push('Reply-To: ' + options.replyTo);
  lines.push('');
  [['text/plain', plain], ['text/html', options.htmlBody]].forEach(function (part) {
    var body = Utilities.base64Encode(part[1], Utilities.Charset.UTF_8);
    lines.push('--' + boundary, 'Content-Type: ' + part[0] + '; charset=UTF-8',
      'Content-Transfer-Encoding: base64', '', (body.match(/.{1,76}/g) || []).join('\r\n'), '');
  });
  lines.push('--' + boundary + '--', '');
  return Utilities.base64EncodeWebSafe(lines.join('\r\n'), Utilities.Charset.UTF_8);
}

function ne_sendTest_(template, label) {
  if (NE_TEST_MODE !== true) {
    throw new Error('Test mode is disabled. No email was sent.');
  }

  var recipient = String(NE_TEST_EMAIL || '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error('Set NE_TEST_EMAIL to your own valid email address first.');
  }

  if (MailApp.getRemainingDailyQuota() < 1) {
    throw new Error('Daily email quota reached.');
  }

  var html = ne_buildBrandedHtml_(template, { signatory: NE_TEST_SIGNATORY });
  var plain = ne_htmlToText_(template.greeting + '\n\n' + template.body + '\n\nWarm regards,\n' + NE_TEST_SIGNATORY + '\n' + NE_SIGNOFF_MESSAGE);

  ne_sendUtf8Email_(
    recipient,
    '[TEST - ' + label + '] ' + template.subject,
    plain,
    {
      name: NE_BRAND_NAME,
      htmlBody: html
    }
  );

  Logger.log('Nurture test sent: ' + label + ' to ' + recipient);
  return 'Test email sent to ' + recipient + ': ' + label;
}


// ============================================================
// THREE ORIGINAL TEST FUNCTIONS — FIRST EMAIL OF EACH STAGE
// ============================================================

function ne_testColdEmail() {
  return ne_sendTest_(ne_getTemplate_('cold', 0, 'Test Client'), 'COLD 1 OF 10');
}

function ne_testWarmEmail() {
  return ne_sendTest_(ne_getTemplate_('warm', 0, 'Test Client'), 'WARM 1 OF 10');
}

function ne_testHotEmail() {
  return ne_sendTest_(ne_getTemplate_('hot', 0, 'Test Client'), 'HOT 1 OF 10');
}


// ============================================================
// OPTIONAL TEST FUNCTION — TEST ANY OF THE 30 EMAILS
// Use index 0–9; this still sends only to NE_TEST_EMAIL.
// ============================================================

function ne_testLibraryEmail(stage, index) {
  var template = ne_getTemplate_(stage, index, 'Test Client');
  var label = String(stage).toUpperCase() + ' ' + (Number(index) + 1) + ' OF 10';

  return ne_sendTest_(template, label);
}


// ============================================================
// HELPERS
// ============================================================

function ne_escapeHtml_(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ============================================================
// EASY TEST SHORTCUTS — RUN THESE FROM THE APPS SCRIPT MENU
// ============================================================

function ne_testColdEmail10() {
  return ne_testLibraryEmail('cold', 9);
}

function ne_testWarmEmail5() {
  return ne_testLibraryEmail('warm', 4);
}

function ne_testHotEmail10() {
  return ne_testLibraryEmail('hot', 9);
}

function ne_testColdEmail1() {
  return ne_testLibraryEmail('cold', 0);
}

function ne_testWarmEmail1() {
  return ne_testLibraryEmail('warm', 0);
}

function ne_testHotEmail1() {
  return ne_testLibraryEmail('hot', 0);
}

function ne_htmlToText_(html) {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, function (match, code) {
      return String.fromCodePoint(Number(code));
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}


/**
 * Converts non-ASCII characters, including emojis, to HTML entities.
 * This helps email clients render emojis and special punctuation correctly.
 */
function ne_encodeNonAsciiHtml_(html) {
  var result = '';

  for (var i = 0; i < html.length; i++) {
    var code = html.charCodeAt(i);

    // Combine UTF-16 surrogate pairs into one Unicode code point.
    if (
      code >= 0xD800 &&
      code <= 0xDBFF &&
      i + 1 < html.length
    ) {
      var next = html.charCodeAt(i + 1);

      if (next >= 0xDC00 && next <= 0xDFFF) {
        code = 0x10000 +
          ((code - 0xD800) << 10) +
          (next - 0xDC00);
        i++;
      }
    }

    if (code > 127) {
      result += '&#' + code + ';';
    } else {
      result += String.fromCharCode(code);
    }
  }

  return result;
}

// ============================================================
// SAVIA PARKWAY (lead source = "page") — welcome, 30 nurture emails, layout
// ============================================================
var NE_SAVIA_LOGO_URL   = 'https://i.imgur.com/qRjZIWH.png';  // change if this is not the logo
var NE_SAVIA_FOOTER_URL = 'https://i.imgur.com/j4iFl10.png';
var NE_SAVIA_FB_URL     = '';  // paste the Facebook page link; blank = no button

// Welcome images, in this exact order. Paste an imgur ID (or a full image URL).
// Blank = skipped.
var NE_SAVIA_IMAGES = [
  { alt: 'Savia Parkway',          id: '' },          // general ads (missing link)
  { alt: 'House computation bank', id: 'UKRJoZW' },
  { alt: 'Per day computation',    id: '77tyGU2' },
  { alt: 'Complete ads',           id: '' },          // complete ads (missing link)
  { alt: 'Dressed up unit',        id: '2dsizCs' }
];

function ne_isSaviaLead_(source) {
  return String(source || '').trim().toLowerCase() === 'page';
}

// Reads the lead source from a lead OBJECT (used by cm_sendWelcome).
function ne_leadSourceFromObj_(lead) {
  lead = lead || {};
  return lead.source || lead.leadSource || lead['lead source'] || lead.lead_source || '';
}

// Finds the lead source column in a lowercase header map (used by NurtureAutomation).
function ne_leadSourceCol_(lh) {
  var names = ['source', 'lead source', 'leadsource', 'lead_source'];
  for (var i = 0; i < names.length; i++) {
    if (lh[names[i]] !== undefined) return lh[names[i]];
  }
  return undefined;
}

function ne_saviaImagesHtml_() {
  return NE_SAVIA_IMAGES.map(function (img) {
    var id = String(img.id || '').trim();
    if (!id) return '';
    var src = /^https?:\/\//i.test(id) ? id : 'https://i.imgur.com/' + id + '.png';
    return '<p style="margin:0 0 16px;"><img src="' + src + '" alt="' + ne_escapeHtml_(img.alt) +
      '" style="display:block;width:100%;max-width:100%;height:auto;border:0;border-radius:6px;"></p>';
  }).join('');
}

function ne_saviaWelcomeTemplate_(clientName) {
  // 1) Short welcome, shown right after "Hi [name]!" and before the images
  var intro =
    "<p><strong>Welcome to Savia Parkway! 🏡</strong></p>" +
    "<p>Salamat sa pag-inquire. Baka may home option ka nang napansin, o nagsisimula ka pa lang mag-isip kung anong bahay ang babagay sa pamilya ninyo.</p>" +
    "<p>Narito ang mga existing Savia reference images para may mabalikan kang visuals habang pinag-uusapan natin ang plano mo. Ang computations at project details na makikita ay kailangan pa ring i-check kung current at applicable sa option mo.</p>";

  // 2) The rest of the text, shown after the 5 images
  var text =
    "<p><strong>🌤️ ANONG ITSURA NG ISANG MAGAANG NA UMAGA PARA SA PAMILYA MO?</strong></p>" +
    "<p>Linggo ng umaga. Wala pang nagmamadaling umalis, kaya sandali kang nakaupo habang umiinom ng kape.</p>" +
    "<p>May nagbubukas ng bintana. May batang nagtatanong kung puwede kayong lumabas mamaya. Yung kasama mo, nag-aayos ng mga gamit na naiwan mula sa buong linggo.</p>" +
    "<p>“Sa magiging bahay natin, sana may oras tayo sa ganito,” sabi niya.</p>" +
    "<p>Hindi bagong sofa o mas magandang kurtina ang unang pumasok sa isip mo.</p>" +
    "<p>Naisip mo yung umagang hindi kailangang magsimula sa pag-uurong ng kung anu-ano. Yung may puwesto ang gamit at may sandaling makapagkuwentuhan bago muling maging abala.</p>" +
    "<p>Simple lang pakinggan. Pero kapag pagod sa trabaho at gawaing-bahay, mahalaga yung pakiramdam na may lugar din para sa pahinga. 💚</p>" +
    "<p>Kaya sa pagtingin mo ng bahay, kasama sa tanong ang buhay na gusto ninyong mabuo roon.</p>" +
    "<p>What would make an ordinary day feel more comfortable for your family? Puwedeng iyon ang maging starting point natin sa Savia Parkway.</p>" +
    "<p><strong>🏡 TINGNAN NATIN ANG BAHAY KASAMA ANG ROUTINE NINYO.</strong></p>" +
    "<p>Sa available home information, puwede nating pag-usapan ang layouts at mga gamit na mahalaga sa pamilya. Mas madaling malaman kung anong detalye ang dapat ipa-confirm kapag may particular kang araw na iniisip.</p>" +
    "<p>Kasama rin ang location sa Brgy. Sanja Mayor, Tanza, Cavite. Kung may regular na hatid, pasok, o lakad, puwede nating tukuyin ang access questions na kailangan mong suriin. Ang actual travel conditions ay kailangan pa ring i-check.</p>" +
    "<p>Para sa budget, puwede nating linawin ang current computation para sa option na gusto mong maintindihan, kasama ang payment phases at assumptions. You deserve a planning reference you can explain at home.</p>" +
    "<p>Kung nakakuha ng attention mo ang Sandbox &amp; Playground Park o Children’s Park &amp; Dog Park sa project information, alamin din natin ang current status at applicable access. Hindi kailangang ipagpalagay na available na ang isang feature para masimulang itanong kung paano ito posibleng bumagay sa inyo.</p>" +
    "<p>We can take these questions one at a time, starting with what matters most to your household.</p>" +
    "<p>Sa mga susunod naming email, mas sisilipin natin ang ordinaryong family moments at mga tanong na makakatulong sa pagtingin ng bahay.</p>" +
    "<p><strong>💬 Anong simpleng routine ang gusto mong mas ma-enjoy ng pamilya sa susunod ninyong bahay?</strong></p>";

  return {
    stage: 'welcome',
    angle: 'Savia welcome',
    subject: CM_SAVIA_SUBJECT_,
    greeting: 'Hi ' + (String(clientName || '').trim() || 'there') + '!',
    body: intro + ne_saviaImagesHtml_() + text,   // welcome, then images, then the rest
    isSavia: true
  };
}
// ---------- 30 Savia nurture emails (10 cold, 10 warm, 10 hot) ----------
function ne_sv_(subject, angle, paras) {
  return { subject: subject, angle: angle,
    body: paras.map(function (p) { return '<p>' + p + '</p>'; }).join('') };
}

var NE_SAVIA_LIBRARY = {
  cold: [
    ne_sv_("🏠 Bago maghapunan, sino ang unang magliligpit?", "Shared family space", [
      "<strong>🏠 HANDA NA ANG HAPUNAN. PERO BAKIT PARANG WALANG SAPAT NA SPACE PARA SA LAHAT?</strong>",
      "Quick question lang… 🤔",
      "Kapag oras na ng hapunan sa bahay ninyo, nakakapagsabay-sabay ba agad ang buong pamilya?",
      "O may kailangan pang magligpit bago makaupo ang lahat?",
      "Baka pamilyar sa iyo ang ganitong gabi…",
      "💻 May laptop pa sa dining table dahil may tinatapos na trabaho.",
      "📚 May batang gumagawa ng assignment at hindi pa tapos magsulat.",
      "🍽 May naghahanda na ng pagkain, pero wala pang sapat na mapaglagyan ng mga plato.",
      "At kapag oras na para kumain?",
      "“Sandali lang, may tinatapos pa ako.”",
      "Kaya may kailangang magligpit muna.",
      "May kailangang lumipat sa sofa.",
      "May kailangang itabi ang gamit kahit hindi pa tapos ang ginagawa.",
      "At pagkatapos kumain, ilalabas na naman ang lahat para ipagpatuloy ang naiwan.",
      "Kasi let's be honest…",
      "Kung minsan lang mangyari, kaya naman nating gawan ng paraan.",
      "Pero paano kung halos gabi-gabi na lang ganito? 🤔",
      "<img src=\"https://i.imgur.com/3ooL4o6.jpeg\" alt=\"Family sharing a crowded dining table for work, homework, and dinner\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Minsan, hindi naman problema kung gaano karami ang ginagawa ng pamilya.",
      "Ang problema…",
      "Sabay-sabay ninyong kailangan ang iisang space.",
      "At habang tumatagal, mapapaisip ka rin.",
      "“Paano kung may mas komportableng setup para sa araw-araw naming routine?”",
      "Kasi ang bahay, hindi lang naman lugar kung saan tayo natutulog.",
      "Dito nagtatrabaho ang ilan.",
      "Dito nag-aaral ang mga bata.",
      "Dito nagpapahinga ang pamilya pagkatapos ng mahabang araw.",
      "At dito rin natin gustong magkaroon ng oras para sa isa't isa. ❤",
      "Pero kapag naghahanap ka na ng bagong bahay, may isa pang challenge.",
      "Minsan, maganda ang property sa pictures. 🏡",
      "Mukhang maluwag ang dining area.",
      "Maayos tingnan ang kitchen.",
      "Maganda ang overall design.",
      "Pero paano mo malalaman kung bagay talaga ang layout sa daily routine ng pamilya mo?",
      "Doon mahalagang tingnan hindi lang kung maganda ang bahay…",
      "Kundi kung paano ninyo magagamit ang bawat space.",
      "<strong>💡 PAANO KUNG MAY HOME LAYOUT NA MAS BAGAY SA DAILY ROUTINE NG PAMILYA MO?</strong>",
      "That's where Savia Parkway comes in. 🏡",
      "Sa halip na tumingin lang sa pictures, puwede nating i-explore ang available home layouts at pag-usapan kung paano maaaring mag-work ang mga ito para sa lifestyle ninyo.",
      "Hindi mo kailangang manghula kung ano ang dapat tingnan.",
      "We can start with what matters most to your family.",
      "<img src=\"https://i.imgur.com/n3UUWWR.jpeg\" alt=\"Parents and child enjoying dinner together in an organized dining area\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "🏡 ANO ANG PUWEDE MONG I-EXPLORE SA SAVIA PARKWAY?",
      "🏠 Home Layouts — Alamin kung paano magagamit ang available space.",
      "Puwede nating tingnan ang floor plans at pag-usapan kung saan maaaring ilagay ang mga importanteng gamit at furniture ninyo.",
      "📚 Everyday Activities — Isaalang-alang ang routine ng bawat family member.",
      "May nag-aaral ba? May nagwo-work from home? May activities bang madalas nagsasabay?",
      "Mas madaling mag-evaluate ng layout kapag malinaw kung ano talaga ang kailangan ninyo.",
      "🌳 Shared Outdoor Spaces — Explore other areas for family activities.",
      "Puwede rin nating alamin ang available shared spaces at kung paano maaaring maging bahagi ang mga ito ng lifestyle ninyo.",
      "🤝 Guided Property Exploration — Hindi mo kailangang alamin ang lahat nang mag-isa.",
      "With the Savia floor plans as our reference, puwede nating tukuyin kung aling spaces ang dapat suriin para sa sabay na work, study, at hapunan ninyo, at alin ang kailangan pang kumpirmahin.",
      "At the end of the day…",
      "Hindi naman kailangang perfect ang bawat sulok ng bahay.",
      "Ang mahalaga, makahanap kayo ng home option na mas akma sa priorities at araw-araw na pangangailangan ng pamilya.",
      "At minsan, nagsisimula iyon sa isang simpleng tanong.",
      "<strong>💬 QUICK QUESTION LANG…</strong>",
      "Sa bahay ninyo, ano ang isang activity na gusto mong magkaroon ng mas komportableng space?",
      "Work-from-home setup ba? 💻",
      "Study area ng mga bata? 📚",
      "O simpleng family time na hindi kailangang magligpit muna ng kung anu-ano? 🍽",
      "Ikuwento mo sa reply kung aling activity ang laging kailangang mag-adjust.",
      "We can start there and explore which available Savia Parkway layouts might fit your family's needs.",
      "No pressure. One step at a time. 💚"
    ]),
    ne_sv_("⏰ Nakauwi ka na. Bakit puro “mamaya” pa rin?", "Everyday family routines", [
      "<strong>⏰ NASA BAHAY KA NA. PERO KAILAN KA TALAGANG MAKAKAUPO KASAMA SILA?</strong>",
      "Pagbukas mo ng pinto, ano ang unang naghihintay sa iyo: pahinga o panibagong gawain? 🤔",
      "Minsan, hindi pa nahuhubad ang sapatos mo, may kasunod nang gagawin.",
      "“Ma, may ikukuwento ako!”",
      "“Sige, anak. Ilalapag ko lang ’to.”",
      "May grocery sa isang kamay. Nasa kabilang balikat ang bag. Sa daanan, may school shoes na kailangan munang itabi bago ka makapasok nang maayos.",
      "Pagdating sa kitchen, naalala mo ang kailangang ihanda para sa baon bukas.",
      "Binuksan mo ang isang bag. Hinanap ang lalagyan. Bumalik para kunin ang naiwan mong pinamili sa upuan.",
      "Tapos may tumawag mula sa sala.",
      "“Pwede na ba akong magkuwento?”",
      "“Mamaya lang. Patapos na.”",
      "Pero bago ka matapos, may naghahanap naman ng notebook. Nasa school bag pala na inilipat mo kanina para hindi nakaharang.",
      "Kaya tumayo ka ulit.",
      "Familiar ba? 😅",
      "Wala namang malaking nangyaring problema.",
      "May mga gamit lang na kailangang ilipat. May hinahanap. May gawaing hindi maituloy dahil may nauna pang kailangang ayusin.",
      "Pero kapag halos gabi-gabi ang ganitong eksena, naiipon din ang maliliit na abala.",
      "Yung oras na akala mo para sa pahinga, napupunta sa paikot-ikot.",
      "Yung kuwentong gustong marinig, napuputol ng isa pang “sandali.”",
      "At pag-upo mo sa wakas, inaantok na pala ang batang kanina pa naghihintay.",
      "<img src=\"https://i.imgur.com/mc529Wf.jpeg\" alt=\"Parent arriving home with groceries while a child waits to talk\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi ka naman nagkulang sa kagustuhang makinig.",
      "Sa dami ng maliliit na lipat at balik, pati oras ninyo sa isa’t isa ay nahahati.",
      "At doon mo maiisip…",
      "“Paano kaya kung mas bagay ang pagkakaayos ng bahay sa paraan ng pag-uwi namin?”",
      "Hindi naman kailangang mawala lahat ng gawaing-bahay para magkaroon ng family time. 💚",
      "Pero mahalagang makita kung saan kayo laging naiipit, nagpapalipat-lipat, o naghihintayan.",
      "<strong>💡 PAANO KUNG ANG ORDINARYONG PAG-UWI NINYO ANG MAGING GUIDE SA PAGTINGIN NG BAHAY?</strong>",
      "Sa Savia Parkway floor plans, puwede nating sundan ang pag-uwi ninyo mula entrance hanggang kitchen: dala, daan, at mga gawaing nagsasabay.",
      "Your everyday routine can be our starting point.",
      "Imbes na tingnan lang kung maganda ang entrance o kitchen sa photos, isipin nating pauwi na kayo at dala ninyo ang karaniwang gamit.",
      "Saan kayo dadaan? Saan puwedeng maglapag? Ano ang mangyayari kapag may kasabay na papasok o lalabas?",
      "Hindi nito ibig sabihin na bawat layout ay babagay agad. Kaya nga natin ito titingnan nang may malinaw na tanong.",
      "<img src=\"https://i.imgur.com/qY3MaXH.jpeg\" alt=\"Parent and child sharing a relaxed conversation on the sofa\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>🏡 ANO ANG PUWEDE NATING TINGNAN SA SAVIA?</strong>",
      "🚪 Arrival routine — Sundan ang unang mga hakbang mula sa entrance.",
      "Puwedeng markahan sa floor plan kung saan ninyo gustong maglagay ng bags o pang-araw-araw na gamit, saka tingnan kung maaapektuhan ang daanan.",
      "🍳 Kitchen activities — Isipin ang sabay na paghahanda at pagkain.",
      "Kung may gumagawa ng baon habang may kumakain, aling bahagi ang pareho nilang kakailanganin? May sukat bang dapat munang linawin?",
      "📝 Practical arrangement — Gamitin muna ang furniture na meron kayo.",
      "Mas madaling matukoy ang kailangang itanong kapag may totoong mesa, cabinet, at routine kang inilalapat sa drawing.",
      "🤝 Guided exploration — May makakausap tungkol sa kulang na details.",
      "The Savia team can help you review the available floor plans and clarify which dimensions or layout details still need confirmation.",
      "Sa ganitong paraan, mas may laman ang pag-uusap ninyo sa bahay.",
      "Hindi lang “gusto ko yung itsura.” May maipapakita ka kung saan posibleng gumana ang routine ninyo at saan kailangan pang tumingin.",
      "Hindi natin maipapangakong mawawala ang bawat “mamaya.”",
      "Pero puwede nating gawing mas malinaw kung anong home setup ang hinahanap mo para sa mga sandaling ayaw mong laging maipagpaliban.",
      "Yung makaupo. Makinig. At maabutan ang kuwento bago matapos ang araw.",
      "<strong>💬 ANONG “SANDALI LANG” ANG PINAKAMADALAS MONG SABIHIN PAG-UWI?</strong>",
      "Pag-aayos ng dala? Paghahanda sa kitchen? O paghahanap ng mga gamit?",
      "Kahit isang maikling eksena sa reply mo: ano ang gusto mong matapos para makaupo ka na kasama sila?",
      "We can use that story to explore which Savia Parkway layout details are worth looking at first.",
      "Isang routine muna. Isang mas malinaw na simula. 💚"
    ]),
    ne_sv_("🚪 Bakit sa labas pa siya tumatanggap ng tawag?", "Privacy and personal space", [
      "<strong>🚪 MAGKAKASAMA KAYO SA BAHAY. MAY PUWESTO RIN BA PARA SA SARILING SANDALI?</strong>",
      "Sino ang tahimik na tumatayo para lang makagamit ng puwesto ang iba?",
      "Hindi dahil ayaw niyang makisama.",
      "Minsan, kailangan lang niyang marinig ang kausap sa phone. 📱",
      "Isipin mo ang isang ordinaryong gabi.",
      "May nanonood sa sala. May batang nagre-review para sa quiz. Yung kasama mo, may importanteng tawag na hindi niya puwedeng ipagpaliban.",
      "“Pahinaan muna, please.”",
      "Hinaan ang TV.",
      "Pero may nagtatanong tungkol sa assignment. May nagbubukas ng cabinet. May dumadaan para kumuha ng tubig.",
      "Kaya lumipat muna siya sa ibang sulok.",
      "Maya-maya, narinig mo na lang…",
      "“Sandali, hanap lang ako ng mas tahimik.”",
      "At ikaw naman, gusto mo sanang magpahinga nang sampung minuto bago magligpit.",
      "Pero saan?",
      "May gumagamit na ng upuan. May nakalatag na school materials sa mesa. May pinapakiusapang tumabi para makadaan ang isa.",
      "Wala namang sadyang nang-iistorbo.",
      "Pare-pareho lang kayong may kailangan sa parehong oras.",
      "Kapag paminsan-minsan, napagbibigyan.",
      "Pero kung iisang tao ang laging lumilipat, humihina ang boses, o nag-aantay matapos ang iba, nakakapagod din.",
      "Pati pahinga, parang kailangan pang ipaalam.",
      "Pati simpleng tawag, may kasamang paghahanap ng puwesto.",
      "At minsan, nauuwi sa inis ang usapang wala naman sanang dahilan para pag-awayan.",
      "“Pwede bang dito muna ako?”",
      "“Eh saan naman ako?”",
      "Ang hirap kapag parehong may punto. 💭",
      "<img src=\"https://i.imgur.com/uVnskHw.jpeg\" alt=\"Family members sharing a busy room while one parent takes a phone call\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Doon mo maiisip na may halaga rin ang personal space, kahit malapit at masaya ang pamilya.",
      "Hindi naman kailangang magkakahiwalay kayo buong gabi.",
      "Sometimes, a little breathing room helps everyone feel more at home.",
      "<strong>💡 PAANO KUNG TINGNAN NATIN ANG LAYOUT AYON SA MGA SANDALING KAILANGAN NINYO NG PRIVACY?</strong>",
      "Sa Savia Parkway, puwede nating gamitin ang sabayang review, tawag, at pahinga bilang guide sa pag-explore ng home layouts.",
      "Hindi room count lang ang pag-uusapan.",
      "Titingnan din kung paano ginagamit ang space, sino ang dumadaan, at anong separation ang mahalaga sa inyo.",
      "May corner bang gusto mong suriin? May room arrangement bang kailangan mong maintindihan bago masabing bagay sa setup ninyo?",
      "Iyon ang mga tanong na puwedeng unahin.",
      "<img src=\"https://i.imgur.com/Qs6o9kL.jpeg\" alt=\"Family members working, studying, and reading in separate areas of a room\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>🏠 ANO ANG MAKAKATULONG SA PAGTINGIN?</strong>",
      "📚 Study time — Isipin kung ano ang nangyayari habang nagre-review ang bata.",
      "Kung may TV o usapan sa kabilang bahagi, saan niya gustong pumuwesto? Gamitin ang floor plan para makita ang relasyon ng mga lugar na iyon.",
      "💻 Calls and work — Sundan ang galaw ng ibang kasama.",
      "May daraan ba sa likod ng desk? Kailangan ba ng pinto o mas malinaw na separation? Markahan ang details na dapat suriin sa exact layout.",
      "🪑 Personal corner — Isama ang sukat ng gagamiting furniture.",
      "Puwedeng mukhang kasya ang chair sa drawing, pero kailangan ding may puwang para makaupo at makadaan ang iba.",
      "🤝 Clearer questions — Alamin kung ano ang kailangan pang makita.",
      "Use the Savia layout to identify the corner or room separation you want to examine. Yung actual sound levels at pakiramdam ng space, kailangan pa ring suriin; hindi iyon masasagot ng photo lang.",
      "Mas nagiging useful ang pagtingin kapag alam mo kung para kanino ang puwesto at kailan ito kailangan.",
      "May basehan ka para malaman kung arrangement lang ang concern o kung ibang layout ang dapat ninyong suriin.",
      "At kapag pinag-usapan ninyo sa bahay, mas madaling ipaliwanag ang kailangan mo.",
      "Hindi lang “gusto ko ng sariling sulok.”",
      "Kundi “gusto kong makapagpahinga sandali habang naipagpapatuloy ninyo ang ginagawa ninyo.”",
      "May puwang para sa sama-sama. May konsiderasyon din para sa bawat isa. 💚",
      "<strong>💬 SINO ANG LAGING NAGHAHANAP NG TAHIMIK NA PUWESTO SA BAHAY NINYO?</strong>",
      "Ikaw ba, yung nagre-review, o yung may work calls?",
      "Sabihin mo sa amin kung anong gawain ang kailangan niyang matapos nang hindi palipat-lipat.",
      "That will help us focus on the Savia floor plan details that matter for your family’s privacy needs."
    ]),
    ne_sv_("📆 Ano ang nangyari sa bahay na “babalikan natin”?", "Delaying the home search", [
      "<strong>📆 NAKA-SAVE PA RIN ANG POST. NAKA-HOLD PA RIN BA ANG TANONG MO?</strong>",
      "Habang naghahanap ka ng photo sa phone, may bahay bang lagi mong nadadaanan sa saved items? 📱",
      "Yung bahay na ipinakita mo minsan sa kasama mo.",
      "“Tingnan natin ’to pag hindi na busy.”",
      "Sumagot siya, “Sige, sa weekend.”",
      "Pero pagdating ng weekend, may school activity pala. May kailangang puntahan si Nanay. At sa natitirang oras, gusto ninyong bumawi ng tulog.",
      "Kaya hindi natuloy.",
      "Wala namang masama roon. May buhay kayong inaasikaso ngayon.",
      "Lumipas ang ilang linggo.",
      "Habang naghahanap ka ng ibang photo, nakita mo ulit ang Savia post na sinave mo.",
      "Naalala mong may gusto kang itanong tungkol sa layout.",
      "O baka yung halagang nasa caption ang hindi mo pa lubos maintindihan.",
      "Binuksan mo ang message box.",
      "Tapos napaisip ka…",
      "“Pero hindi pa naman kami ready lumipat.”",
      "“Baka kailangan may viewing date na.”",
      "“Baka dapat alam na namin lahat ng gusto namin.”",
      "Kaya isinara mo muna.",
      "Sa susunod na lang ulit.",
      "<img src=\"https://i.imgur.com/h3ItPaI.jpeg\" alt=\"Couple looking concerned while reviewing a phone and household paperwork\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Doon pala bumibigat ang pagbalik sa search: yung gusto mo lang linawin, parang hinihingan ka na ng buong plano.",
      "Magtanong ng layout… parang kailangan pumili na ng bahay.",
      "Magtanong ng amount… parang kailangan handa na ang budget.",
      "Magtanong ng location… parang kailangan may petsa na ng pagbisita.",
      "At dahil mabigat isipin nang sabay-sabay, kahit yung kayang linawin ngayon ay naiiwan ding hindi nasasagot.",
      "Pag nag-usap kayo ulit sa bahay, pareho pa rin ang hulaan.",
      "“Hindi ko alam, hindi ko pa naitanong.”",
      "Kaya parang wala kayong bagong mapagbasehan.",
      "Pero paano kung hindi mo kailangang buuin ang buong plano para makakuha ng unang sagot? 🤔",
      "Baka ang kailangan mo ngayon ay malaman lang kung worth balikan ang option kapag mas maluwag na ang schedule ninyo.",
      "That is a useful starting point, too.",
      "<strong>💡 PUWEDENG ISANG TANONG MUNA ANG PAGBALIK MO SA SAVIA PARKWAY.</strong>",
      "Yung Savia layout, computation, o location detail na unang nakakuha ng interest mo ang puwede nating balikan, isang tanong muna.",
      "Hindi kailangang gawing reservation o viewing request ang bawat inquiry.",
      "Sabihin mo lang kung anong detail ang gusto mong malaman at kung nasa early planning stage pa kayo.",
      "Mas malinaw din para sa team kung anong impormasyon ang makakatulong sa iyo ngayon.",
      "<img src=\"https://i.imgur.com/ITkG4mC.jpeg\" alt=\"Couple reviewing home plans and writing down their questions together\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>📝 ANONG UNANG SAGOT ANG MAKAKATULONG SA PAGPAPLANO?</strong>",
      "🏠 Layout reference — Alamin kung anong home layout ang nasa post.",
      "Kapag may tamang floor plan kang babalikan, mas madali mong maipapakita sa pamilya kung ano ang nakakuha ng interest mo.",
      "💰 Amount clarification — Ituro ang mismong figure sa caption.",
      "The Savia team can help clarify what that amount refers to and which current pricing or payment details still need confirmation.",
      "📍 Location check — Magsimula sa isang regular na destination.",
      "Kung biyahe ang iniisip mo, puwedeng gamitin ang Savia Parkway sa Brgy. Sanja Mayor, Tanza bilang starting point sa pagtingin sa ruta, nang walang inaakalang travel time.",
      "📌 A note for later — Itabi ang sagot kasama ng tanong.",
      "Isulat kung kailan nakuha ang reference at alin ang kailangang ipa-update kapag binalikan mo. Hindi kailangang umasa sa memory o lumang screenshot lang.",
      "May pakinabang ang maliit na hakbang na iyon.",
      "Sa susunod na mapag-usapan ninyo ang bahay, may isang malinaw na detail na kayong hawak.",
      "At kung hindi pa akma sa timing ninyo, mas naiintindihan mo rin kung bakit.",
      "Hindi lahat ng pag-uusisa ay kailangang humantong agad sa paglipat.",
      "Minsan, paraan lang ito ng pag-aalaga sa planong gusto ninyong paghandaan bilang pamilya. 💚",
      "<strong>💬 ANO ANG TANONG NA LAGI MONG SINASABING “SA SUSUNOD NA LANG”?</strong>",
      "Balikan mo ang saved Savia post at ituro sa reply ang detail na gusto mong maintindihan. Kahit wala ka pang moving date.",
      "One question today can give you a clearer reference for a future conversation at home.",
      "Doon muna tayo. Sa sagot na kailangan mo ngayon."
    ]),
    ne_sv_("🌧️ Pagbukas ng pinto, saan mapupunta ang basa?", "Home comfort and practical concerns", [
      "<strong>🌧️ MAGANDA ANG BAHAY SA MAARAW NA PHOTO. PAANO SA GABING BASA KAYONG UMUWI?</strong>",
      "May isang eksenang bihirang makita sa property photos.",
      "Yung pauwi kayong may payong, grocery, at batang ayaw nang mabasa ang medyas. ☔",
      "Nasa tapat ka na ng pinto.",
      "“Sandali, huwag ka munang humakbang.”",
      "Hawak mo pa ang tumutulong payong. May dala ka pang pinamili. Yung sapatos naman sa tabi ng entrance, kailangan munang iusog para may matapakan kayo.",
      "Gusto mong maibaba ang grocery.",
      "Pero ayaw mong mailapag sa basa.",
      "Gusto mong isara ang payong.",
      "Pero may kasunod ka pang gustong sumilong.",
      "Tapos may naalala ka…",
      "“Yung sinampay!”",
      "Kaya habang may nagpupunas ng paa, may nagmamadaling kumuha ng mga damit.",
      "May upuang naging pansamantalang sabitan. May bag na nailapag kung saan may bakante.",
      "Sa ilang minuto, ang dating malinis na daanan ay puno na ulit ng kailangang ayusin.",
      "Kung minsan lang, natatawa na lang kayo.",
      "Pero kapag madalas umulan, paulit-ulit din ang pagpupunas, paglilipat, at paghahanap ng puwestong patuyuan.",
      "At kapag pagod na ang lahat, yung simpleng “pakitabi muna” ay puwedeng maging simula ng tampuhan.",
      "Hindi naman dahil sa payong lang.",
      "Kundi dahil pare-pareho kayong gustong makapasok, makapag-ayos, at makapagpahinga.",
      "<img src=\"https://i.imgur.com/8B0MQLm.jpeg\" alt=\"Parent and child arriving in the rain with groceries, an umbrella, and wet shoes\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Doon lumalabas ang mga tanong na hindi mo agad maiisip habang tumitingin sa magandang sala.",
      "Saan ilalagay ang basa?",
      "Saan dadaan ang kasunod?",
      "Ano ang magiging setup kapag hindi ideal ang araw?",
      "Sa gabing gusto mo na lang makapasok at magpalit ng damit, lumilinaw kung aling parte ng bahay ang dapat madaling gamitin.",
      "Comfort is also about how a home works on the inconvenient days. 💚",
      "<strong>💡 GAMITIN NATIN ANG MAULANG PAG-UWI SA PAG-EXPLORE NG SAVIA PARKWAY.</strong>",
      "Sa available Savia home layouts, entrance at galaw ninyo sa loob ang puwedeng unang suriin, gamit ang totoong dalang payong, sapatos, at pinamili bilang guide.",
      "Hindi lang kung saan maganda ang sofa.",
      "Kundi kung paano ninyo gagamitin ang entrance, daanan, at mga puwestong iniisip ninyong paglagyan ng gamit.",
      "Wala tayong kailangang ipagpalagay na may partikular na drying area o storage. Kung mahalaga iyon sa iyo, gagawin natin siyang malinaw na tanong.",
      "<img src=\"https://i.imgur.com/wzWjqT8.jpeg\" alt=\"Family organizing shoes and belongings near a home entrance\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>🏡 ANONG PRACTICAL DETAILS ANG PUWEDE MONG UNAHIN?</strong>",
      "🚪 Entry space — Tingnan ang unang galaw pagpasok.",
      "Sa floor plan, isipin kung saan tatayo habang naghuhubad ng sapatos at kung makakadaan pa ang ibang kasama. Markahan kung may sukat na kailangang malaman.",
      "☔ Wet items — Ilista ang mga gamit na kailangan ng puwesto.",
      "Payong, kapote, sapatos, o laundry? Magkaiba ang kailangang arrangement ng bawat isa. Mas madaling suriin ang layout kapag alam kung ano ang itatabi ninyo.",
      "🧺 Laundry routine — Itanong ang angkop na setup at applicable restrictions.",
      "The Savia team can help identify which details about the exact home option are available and which need further confirmation before you plan an arrangement.",
      "📍 Rainy-day access — Ihiwalay ang tanong tungkol sa property at sa ruta.",
      "Kung kondisyon ng lugar o daan kapag malakas ang ulan ang concern, hingin ang relevant information at alamin kung ano ang maaari pang i-check. Hindi patunay ng flood conditions ang magandang photo o drawing.",
      "Mas may saysay ang notes mo kapag malinaw kung ano ang gusto mong malaman.",
      "May tanong para sa loob ng bahay. May hiwalay na tanong para sa pagpunta at pag-uwi.",
      "At may basehan ka para malaman kung anong detail ang dapat makita bago ka magkaroon ng conclusion.",
      "Hindi naman kailangang maging komplikado ang unang pagtingin.",
      "Magsimula lang sa bagay na lagi ninyong inaasikaso kapag umuulan.",
      "Yung gusto mong matapos nang mas maayos para makapagpalit na ang bata at makapagpahinga na kayong lahat.",
      "<strong>💬 KAPAG BASA KAYONG UMUWI, ANO ANG UNANG NAGIGING ABALA?</strong>",
      "Yung entrance? Mga basang gamit? O ang lugar para sa laundry?",
      "Sa reply mo, piliin ang unang abalang gusto mong maayos sa maulang pag-uwi.",
      "That gives us a practical starting point for reviewing the relevant Savia layout or access details, without guessing about rainy-day conditions."
    ]),
    ne_sv_("🚦 “Pauwi na.” Anong oras ka talaga nakakarating?", "Location and commute priorities", [
      "<strong>🚦 GAANO KARAMING ORAS SA BAHAY ANG NASA HULING BAHAGI NG BIYAHE MO?</strong>",
      "“Hihintayin ka namin?” May gabing ang hirap sagutin ng simpleng tanong na iyon.",
      "Tapos may kasunod agad na reply.",
      "“Hihintayin ka namin?”",
      "Tiningnan mo ang mapa.",
      "Mukhang kaya naman.",
      "“Sige, malapit na.”",
      "Pero pagdating sa sakayan, may pila pala. Pagbaba, kailangan mo pang dumaan para kunin ang isang pinabili.",
      "Sa huling bahagi ng biyahe, may dagdag pang hintayan at lakad.",
      "Pagbukas mo ng pinto, nakaligpit na ang mga plato.",
      "“Kumain na sila. Inantok na kasi yung bata.”",
      "May pagkain ka pa rin namang naabutan.",
      "Pero yung kuwentuhan sa mesa, tapos na.",
      "Isang gabi lang iyon. Naiintindihan naman ng pamilya.",
      "Ang mahirap, kung halos ganito ang bawat weekday. ⏰",
      "Yung maikling oras na plano mong ilaan sa homework, napunta sa paghihintay ng sakay.",
      "Yung dapat sabay kayong mag-aayos para bukas, naiwan na naman sa kasama mong mas maagang nakauwi.",
      "At kapag tinanong ka kung bakit pagod ka, minsan wala ka nang mahabang sagot.",
      "“Ang biyahe lang.”",
      "<img src=\"https://i.imgur.com/HsowqD7.jpeg\" alt=\"Parent arriving home at night after the family dining table has been cleared\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kaya sa paghahanap ng bahay, hindi maliit na detail ang location.",
      "Pero may tanong na madaling makalimutan…",
      "Kapag sinabing “malapit,” malapit para sa anong route, anong sakay, at anong oras?",
      "Puwedeng magkaiba ang pasok at uwi.",
      "Puwedeng may school stop ka pa bago work.",
      "Puwedeng ibang shift ang kasama mo, kaya hindi pareho ang magiging experience ninyo.",
      "Kaya may bigat ang pagitan ng “malapit sa mapa” at “aabot ako sa oras na mahalaga sa atin.”",
      "Ang gusto mo talagang malaman ay kung praktikal ang biyahe para sa buhay ninyo pagkatapos nito. 💚",
      "<strong>💡 PAANO KUNG ISANG TOTOONG WEEKDAY TRIP ANG GAMITIN SA PAGTINGIN SA SAVIA PARKWAY?</strong>",
      "Kung ini-explore mo ang Savia Parkway sa Brgy. Sanja Mayor, Tanza, puwede nating simulan sa destination na pinakamahalaga sa routine mo.",
      "Work ba? School? O yung pabalik na biyahe kapag pagod ka na?",
      "The goal is to understand the route you would actually repeat, with your own schedule in mind.",
      "Hindi tayo mag-a-assume ng travel time mula sa caption lang.",
      "<img src=\"https://i.imgur.com/CWh49UL.jpeg\" alt=\"Family spending time together at a table with homework and a laptop\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>📍 ANO ANG PUWEDE NATING ISAMA SA LOCATION CHECK?</strong>",
      "🚌 The whole journey — Mula sa paglabas hanggang sa mismong pupuntahan.",
      "Isama ang paghihintay, transfers, at huling lakad. Kapag kumpleto ang tingin, mas madaling malaman kung aling bahagi ang kailangan mong siyasatin.",
      "🕒 Your actual schedule — Gamitin ang karaniwang oras ng alis.",
      "Kung uwi ang concern, iyon ang subukang i-check. Ang isang weekend trip ay maaaring hindi kapareho ng weekday routine mo.",
      "🎒 Family stops — Isama ang hatid, sundo, at errands.",
      "Kung may isa pang taong maaapektuhan ng location, pakinggan din ang biyahe niya. Mas useful ang comparison kapag kasama ang galaw ng buong pamilya.",
      "📝 Questions to verify — Ilista ang route details na hindi pa malinaw.",
      "Ask us about Savia Parkway’s location in Brgy. Sanja Mayor, Tanza and the available access information. Mula roon, i-check ang actual transport at conditions para sa oras ng uwi mo.",
      "Sa pag-uusap ninyo sa bahay, may mas konkretong basehan.",
      "Alam ninyo kung saan may hintayan, kung sino ang kailangang mag-adjust, at kung aling route ang dapat pang subukan.",
      "Baka okay sa inyo ang magiging biyahe.",
      "Baka may trade-off na kailangan munang pag-usapan.",
      "Parehong mahalagang malaman bago ka ma-attach sa isang option dahil lang maganda ito sa photos.",
      "Hindi naman kailangang sagutin lahat ngayon.",
      "Magsimula sa isang biyahe na gusto mong maintindihan nang mas maayos.",
      "<strong>💬 ANONG MOMENT SA BAHAY ANG GUSTO MONG MAS MADALAS MAABUTAN?</strong>",
      "Hapunan? Homework time? O simpleng kuwentuhan bago matulog?",
      "Isulat sa reply ang regular destination at oras ng uwi mo; iyon ang biyahe na dapat nating unahing intindihin.",
      "We can start there and identify the route questions worth exploring for Savia Parkway."
    ]),
    ne_sv_("💬 Pareho ba kayo ng iniisip na “bagay sa atin”?", "Understanding priorities", [
      "<strong>💬 IISANG BAHAY ANG HINAHANAP NINYO. PAREHO BA ANG GUSTO NINYONG GUMAAN?</strong>",
      "Sa family chat ninyo, iisa ba ang ibig sabihin ng “bagay sa atin”?",
      "Minsan, sabay-sabay kayong may sagot.",
      "“Basta maayos ang sala.”",
      "“Ako, ayoko nang sobrang habang biyahe.”",
      "“Sandali, magkano muna ang kailangan?”",
      "Tapos may nag-send ng bagong property photo sa group chat.",
      "“Ang ganda ng kitchen nito!” 🏡",
      "Nabaling ang usapan.",
      "May tumingin sa kulay. May nagtanong sa rooms. May nag-like lang kasi nasa trabaho pa.",
      "Pagdating ng gabi, ang dami ninyong napag-usapan.",
      "Pero kapag tinanong kung ano talaga ang una ninyong hahanapin, wala pa ring malinaw na sagot.",
      "Kaya sa susunod na listing, ganoon ulit.",
      "Maganda para sa isa. May kulang para sa iba.",
      "At minsan, may nasasabi nang…",
      "“Parang lahat na lang may problema.”",
      "Pero baka hindi naman pagiging mapili ang dahilan.",
      "Baka magkaibang araw lang ang nasa isip ninyo.",
      "Yung may gustong mas maayos na sala, naaalala ang gabing may bisita at may batang kailangang gumawa ng assignment.",
      "Yung may concern sa location, iniisip ang oras na hindi niya naabutan ang hapunan.",
      "Yung laging nagtatanong sa amount, may listahan ng bills na ayaw niyang mapabayaan.",
      "Lahat may dahilan.",
      "Pero kung pangalan lang ng feature ang naririnig, madaling maging debate kung sino ang dapat masunod.",
      "At habang walang malinaw na priority, bawat bagong photo ay puwedeng magbalik sa inyo sa umpisa.",
      "Nakakapagod din iyon.",
      "Lalo na kung pareho naman kayong naghahanap ng paraan para gumaan ang buhay ng pamilya.",
      "<img src=\"https://i.imgur.com/1tr51uI.jpeg\" alt=\"Couple discussing different home priorities with plans and a tablet on the table\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Bago maghanap ng iisang sagot, baka kailangan munang marinig ang dahilan ng bawat isa. 💚",
      "Your family's priorities become clearer when the stories behind them are heard.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE TAYONG MAGSIMULA SA PANGANGAILANGAN BAGO SA MGA PICTURE.</strong>",
      "Sa Savia, may konkretong reference para sa usapan: floor plan para sa space, location sa Tanza para sa ruta, at current computation para sa budget questions ninyo.",
      "Hindi kailangang pareho agad ang ranking ninyo.",
      "Ang mahalaga, alam natin kung ano ang dapat sagutin ng layout, location, o current computation bago ninyo masabing worth exploring ang option.",
      "That gives the conversation a clearer direction.",
      "<img src=\"https://i.imgur.com/QGOB3B1.jpeg\" alt=\"Parents and child reviewing home plans together at the dining table\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>📝 PAANO NATIN MAGAGAWANG MAS KONKRETO ANG MGA PRIORITY?</strong>",
      "🏠 Family space — Ikuwento ang oras na pinaka-sabay-sabay kayo.",
      "Kung iyon ang concern, gamitin ang available floor plan para tingnan ang activities, furniture, at daanan. Mas malinaw ang tanong kaysa basta “maluwag ba?”",
      "📍 Daily travel — Pangalanan ang biyahe na mahirap ngayon.",
      "Kung oras sa bahay ang mahalaga, i-check ang actual route at schedule mula sa location ng Savia. Iwasang umasa sa general claim na malapit.",
      "💰 Comfortable planning — Tukuyin kung anong amount o payment timing ang concern.",
      "The Savia team can help you review current information for the option in question, including details that need confirmation. Kayo pa rin ang magtatakda kung ano ang komportable sa pamilya.",
      "🤝 Shared understanding — Ilista ang hindi puwedeng mawala at ang puwedeng pag-usapan.",
      "May requirement bang kailangan talaga? May preference bang gusto ninyo pero kaya pang i-adjust? Kapag malinaw ito, mas madaling makita ang tunay na compromise.",
      "Sa susunod na may mag-send ng bagong photo, may babalikan na kayong tanong.",
      "“Makakatulong ba ito sa pinakaimportante sa atin?”",
      "Kung wala pang sagot, alam ninyo kung ano ang itatanong.",
      "Kung hindi tugma, mas madaling ipaliwanag kung bakit.",
      "At kung may magandang posibilidad, alam din ninyo kung ano ang dahilan para tingnan pa.",
      "Hindi kailangang may manalo sa usapan.",
      "Ang gusto ninyo ay isang desisyong naiintindihan at napag-iisipan nang magkasama.",
      "<strong>💬 KUNG ISANG BAGAY LANG ANG GUSTO NINYONG GUMAAN SA BAGONG BAHAY, ANO IYON?</strong>",
      "Reply mo yung priority at kahit isang pangungusap kung bakit mahalaga iyon sa inyo.",
      "From your priority, we can identify which Savia reference will be most useful for your next family conversation.",
      "Pakinggan muna ang kuwento. Saka natin tingnan ang option. 💚"
    ]),
    ne_sv_("📸 Kasya ang mesa sa photo. Paano ang mga nakaupo?", "Evaluating floor plans", [
      "<strong>📸 NAIIMAGINE MO NA ANG GAMIT NINYO SA LOOB. MAY DADAAN PA BA KAPAG NANDOON NA?</strong>",
      "May photo na isang tingin pa lang, nailipat mo na sa isip ang mga gamit ninyo…",
      "“Dito natin ilalagay yung mesa natin.”",
      "Parang ang dali nang makita sa isip. 🏠",
      "Nandoon ang dining table. Nasa kabila ang cabinet. Yung sofa, bagay sa harap.",
      "Ipinakita mo sa kasama mo.",
      "“Oo nga. Mukhang kasya.”",
      "Tapos tumingin ka sa totoong mesa ninyo habang may kumakain.",
      "May upuang kailangang hilahin paatras.",
      "May batang tumatayo para kumuha ng tubig.",
      "May galing sa kitchen na may dalang plato.",
      "At kapag may kailangang buksan ang cabinet, may nakikiusap muna…",
      "“Pausog lang saglit.”",
      "Sa photo, tahimik ang lahat ng furniture.",
      "Sa bahay ninyo, gumagalaw ang mga tao.",
      "Doon nagsisimulang magkaiba ang “kasya sa drawing” at “komportableng gamitin.”",
      "Puwedeng pasok ang haba ng mesa, pero wala palang sapat na puwang para mahila ang upuan ayon sa kailangan ninyo.",
      "Puwedeng maganda ang cabinet sa isang corner, pero may pinto namang kailangang bumukas sa parehong lugar.",
      "Kung hindi mo pa ito naiisip, madaling ma-excite sa pag-aayos.",
      "Baka may ma-order ka nang bagong gamit.",
      "Baka may maipangako ka nang dadalhin ang paboritong furniture ng pamilya.",
      "Tapos saka ninyo malalaman na may sukat o daanang hindi pala naisama sa plano.",
      "May dagdag na gastos. May gamit na kailangang palitan. May routine na kailangan na namang pagbigyan.",
      "Sayang, lalo na kung kaya sanang itanong nang mas maaga.",
      "<img src=\"https://i.imgur.com/2M2RRKd.jpeg\" alt=\"Couple checking the space around dining furniture with a tape measure\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi mo naman kailangang maging interior designer para makapagsimula. 📏",
      "Kailangan mo lang isipin kung paano ninyo talaga ginagamit ang mga gamit na iyon.",
      "A floor plan becomes more useful when your family's movements are part of the picture.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING ISAMA SA PAGTINGIN ANG MESA NINYO AT ANG TAONG DADAAN SA LIKOD NITO.</strong>",
      "Gamit ang available Savia floor plans, puwede nating ilapat ang sukat ng isang mahalagang furniture piece bago mo planuhin ang buong arrangement.",
      "Mesa ba? Sofa? O yung cabinet na maraming kuwento ng pamilya?",
      "Ilapat natin ang sukat nito sa relevant floor plan, kasama ang puwang na kailangan para magamit.",
      "Hindi kailangan sabay-sabay ang buong bahay.",
      "One familiar piece can help you ask more practical questions.",
      "<img src=\"https://i.imgur.com/NKgfQCn.jpeg\" alt=\"Couple measuring furniture and comparing its dimensions with a floor plan\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>📐 ANO ANG PUWEDE MONG ISAMA SA UNANG FLOOR PLAN REVIEW?</strong>",
      "🪑 Furniture size — Sukatin ang mismong gamit na dadalhin.",
      "Mas malinaw ang comparison kaysa umasa sa laki ng furniture sa display photo. Kung wala pang exact room dimension, markahan muna itong tanong.",
      "🚶 Walking space — Sundan ang galaw habang may gumagamit na.",
      "Isipin ang taong may dalang pagkain, ang batang tumatayo, o ang papunta sa ibang room. Saan sila dadaan kapag may nakaupo na?",
      "🚪 Opening clearance — Tingnan ang kailangang bumukas.",
      "Pinto, cabinet, drawer, at upuan: may sariling galaw ang mga ito. Puwedeng subukan sa drawing ang ibang arrangement bago magkaroon ng conclusion.",
      "🤝 Details to confirm — Itanong ang kulang para sa exact layout.",
      "The Savia team can help review available dimensions and clarify what needs further checking. Photos alone cannot confirm whether your particular furniture arrangement will work.",
      "May practical kang maiuuwi mula sa ganitong review.",
      "Alam mo kung aling sukat ang hawak mo na.",
      "Alam mo kung aling arrangement ang gusto mong subukan.",
      "At kung sakaling bumisita ka sa ibang pagkakataon, may specific ka nang part na gustong makita o sukatin.",
      "Mas may basehan din ang usapan ninyo bago bumili ng bago o magdesisyong may iiwan.",
      "Kasi yung mesa ninyo, hindi lang bagay na kailangang magkasya.",
      "Doon kayo kumakain, gumagawa ng projects, at nagkukuwentuhan.",
      "Mahalagang isipin kung paano iyon magpapatuloy sa home option na tinitingnan ninyo. 💚",
      "<strong>💬 ANONG GAMIT ANG AYAW MONG HULAAN LANG KUNG KASYA?</strong>",
      "Banggitin sa reply ang gamit na iyon at ang galaw na kailangan ninyo kapag ginagamit ito.",
      "We’ll use that as the reference for the Savia measurements or clearances you want to check."
    ]),
    ne_sv_("🛝 Bakit laging sa Sabado na lang ang laro?", "Family activities and shared spaces", [
      "<strong>🛝 “PUWEDE TAYONG LUMABAS?” BAKIT PARANG ANG HIRAP ISINGIT SA ORDINARYONG HAPON?</strong>",
      "Kababa pa lang ng school bag, may tanong na agad.",
      "“Ma, laro tayo sa labas?”",
      "Tumingin ka sa oras.",
      "May homework pa mamaya. May niluluto ka na. May laundry pang kailangang tiklupin bago dumating ang iba.",
      "“Sa Sabado na lang, anak.”",
      "Tumango siya.",
      "Kinuha ang tablet. Umupo sa dating puwesto.",
      "Gusto mo rin namang makitang tumakbo siya, maglaro, o magkuwento habang naglalakad kayo. 🌳",
      "Pero kung ang maikling labas ay may kasamang paghahanda, sakay, at paghahanap ng mapupuntahan, parang kailangan ng buong plano.",
      "At sa ordinaryong weekday, wala na kayong ganoong kahabang oras.",
      "Kaya naipagpapaliban.",
      "Sa susunod na araw, ganoon ulit.",
      "“Bukas na lang?”",
      "Pagdating naman ng Sabado, may errands. May kailangang bisitahin. O umuulan sa oras na pareho kayong libre.",
      "Hindi naman dahil ayaw mong samahan siya.",
      "Magkasama kayong gustong lumabas; yung schedule lang ng bahay ang hindi madaling pagbigyan.",
      "<img src=\"https://i.imgur.com/QxAYhvL.jpeg\" alt=\"Child sitting indoors with a device while a parent prepares a meal\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "At habang paulit-ulit ang “sa weekend,” mapapaisip ka rin…",
      "“Paano kung may outdoor activity na mas madaling isama sa routine namin?”",
      "Hindi kailangang malaking lakad.",
      "Baka kaunting oras lang pagkatapos ng school.",
      "Baka paglalakad habang ikinukuwento niya ang nangyari sa klase.",
      "Baka simpleng pagkakataong mailayo muna ang mata sa screen at makasama ka.",
      "Yung maliliit na sandaling iyon, may halaga rin. 💚",
      "Kaya kapag tumitingin ka ng bahay, may saysay ding tanungin kung paano ninyo magagamit ang shared spaces.",
      "Hindi lang kung maganda ang amenity sa photo.",
      "Kundi kung bagay ito sa edad, oras, at paraan ng pagsasama ninyo bilang pamilya.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING I-EXPLORE ANG SHARED OUTDOOR SPACES GAMIT ANG TOTOONG HAPON NINYO.</strong>",
      "May family activity spaces na binabanggit sa Savia materials, gaya ng Sandbox &amp; Playground Park. Puwede nating alamin kung paano ito nauugnay sa maikling playtime na iniisip ninyo.",
      "Kung interesado ka sa Sandbox &amp; Playground Park o Toddler Playground, puwede nating itanong ang current details, access, at kung ano ang maaari mong makita.",
      "Hindi natin kailangang ipagpalagay na pareho ang setup o paggamit para sa bawat pamilya.",
      "Your child's age and your everyday schedule matter in the evaluation.",
      "<img src=\"https://i.imgur.com/I6oMi1J.jpeg\" alt=\"Parents and young child playing with a ball on a grassy outdoor area\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>🌳 ANO ANG MAGANDANG ALAMIN BAGO MAG-IMAGINE NG WEEKDAY PLAYTIME?</strong>",
      "🧒 Age and activity — Anong laro ang gusto ng bata?",
      "Iba ang kailangan ng toddler sa batang mas malaki na. Mas malinaw ang tanong sa space kapag alam natin kung sino ang gagamit at anong supervision ang kailangan.",
      "📍 Route from home — Paano kayo makakarating at makakabalik?",
      "Tingnan ang relevant plan o location details para sa home option na iniisip ninyo. Alamin kung ano pa ang kailangang suriin bago sabihing practical ang lakad.",
      "🕒 Actual use — Ano ang current access at applicable rules?",
      "The Savia team can help clarify available information about the spaces, their status, and any details that still need confirmation. Mahalaga iyon bago ninyo isama sa inaasahang routine.",
      "🤝 Time together — Sino ang sasama at kailan?",
      "Kung may adult na laging naka-duty sa hapon, isama ang schedule niya sa pag-iisip. Mas realistic ang plano kapag kasali ang taong maghahanda, sasama, at magbabalik sa bata.",
      "Kapag may sagot sa mga ito, mas madaling timbangin ang tunay na pakinabang.",
      "Magiging bahagi ba ng ordinaryong araw? O mas bagay pala sa ibang oras?",
      "Alin ang tugma sa pamilya ninyo, at alin ang kailangan pang malaman?",
      "Walang kailangang pangakong magiging araw-araw agad ang laro.",
      "Ang mahalaga, nakikita mo kung paano posibleng magkaroon ng lugar ang family activities sa buhay ninyo.",
      "Yung hindi laging puro “sa Sabado na lang.”",
      "<strong>💬 ANONG MAIKLING LABAS ANG GUSTO MONG MAS MADALAS NINYONG MAGAWA?</strong>",
      "Playtime ba, paglalakad, o simpleng pahinga sa labas kasama ang bata?",
      "Anong laro ang una niyang hahanapin? Ikuwento sa reply, pati age group kung komportable ka, para mas specific ang tanong natin tungkol sa space.",
      "Your answer will guide which Savia play-space details, current access, and arrangements we should ask about."
    ]),
    ne_sv_("⏳ May gusto ka na. Bakit hindi ka pa kampante?", "Building buyer confidence", [
      "<strong>⏳ INTERESADO KA NAMAN. ANO ANG KULANG PARA MAS MAGING PANATAG KA?</strong>",
      "May tanong na kayang magpabigat ng isang ordinaryong kuwentuhan…",
      "“May napili na ba kayong bahay?”",
      "Napangiti ka muna.",
      "“Tinitingnan pa namin.”",
      "Ang totoo, may Savia layout ka nang ilang beses binalikan.",
      "Naipakita mo na sa kasama mo. May bahagi kayong nagustuhan. May na-imagine na rin kayong ordinaryong gabi roon. 🏡",
      "Pero noong napag-usapan ang next step, may isang tanong na hindi mo masagot.",
      "Para saan nga ulit yung line sa computation?",
      "Yung sukat bang nakita ninyo ay para sa mismong layout na tinutukoy?",
      "At pareho ba kayong komportable sa timing?",
      "Kaya hindi pa kayo nagpatuloy.",
      "Kinabukasan, may nagtanong ulit.",
      "“Bakit ang tagal ninyong pumili?”",
      "Napaisip ka tuloy kung sobra ka bang nag-aalala.",
      "Baka dapat mas mabilis ka.",
      "Baka kailangan mo lang sabihing okay na.",
      "Pero pagdating sa bahay, bumalik pa rin yung parehong tanong.",
      "At mahirap magpaliwanag ng desisyong hindi mo pa naiintindihan nang buo.",
      "Lalo na kung buong pamilya ang maaapektuhan.",
      "Hindi lang naman magandang picture ang pinag-uusapan ninyo.",
      "Kasama ang budget, araw-araw na routine, at mga planong kailangan ninyong pagkasunduan.",
      "Kapag pinilit mong tapusin ang usapan habang may kulang pa, puwedeng sumama ang hindi pagkakaintindihan sa susunod na step.",
      "Akala mo pareho kayo ng nabasa.",
      "Akala niya ibang petsa ang tinutukoy.",
      "At saka pa lang lalabas na may kailangang linawin.",
      "<img src=\"https://i.imgur.com/OVyQYxr.jpeg\" alt=\"Couple reviewing property information with concerned expressions\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Pwede palang may gusto ka na at may dahilan ka pa ring maghinay-hinay.",
      "Baka may specific na tanong pang walang sagot.",
      "O may sagot na, pero kailangan ninyo ng tahimik na oras para pag-usapan bilang pamilya. 💚",
      "Those are different needs, and it helps to know which one you have.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING UNAHIN ANG KULANG NA LINAW BAGO ANG MALAKING DESISYON.</strong>",
      "Hindi kailangang isang buong listahan agad.",
      "Puwede mong ituro ang mismong detail na nagpapahinto sa iyo.",
      "Kung nasa Savia computation, aling line ang gusto mong maintindihan bago pag-usapan ang budget sa bahay?",
      "Kung nasa floor plan, aling part?",
      "Kung timing, anong petsa o step ang hindi pa ninyo maintindihan?",
      "Mas madaling malaman kung anong reference ang kailangan kapag malinaw ang tanong.",
      "<img src=\"https://i.imgur.com/REGpc7y.jpeg\" alt=\"Couple discussing property paperwork with an agent at a table\" width=\"536\" style=\"display:block;width:100%;max-width:1376px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "<strong>📝 ANO ANG PUWEDENG MAKATULONG SA MAS KAMPANTENG PAG-IISIP?</strong>",
      "💰 A clearer breakdown — Balikan ang amount na hindi mo maipaliwanag.",
      "Puwedeng hingin ang current information para sa exact option at linawin kung ano ang confirmed, estimated, o kailangan pa ng further checking. Mas useful iyon kaysa hulaan mula sa lumang screenshot.",
      "🏠 The right layout reference — Siguraduhing iisang floor plan ang tinitingnan ninyo.",
      "Kung may concern sa arrangement o sukat, markahan ang mismong bahagi. Alamin kung available na ang sagot o kung kailangan pang makita at kumpirmahin.",
      "📆 A shared understanding of timing — Ihiwalay ang sariling plano sa property details.",
      "The Savia team can help clarify the applicable information and any dates that still need confirmation. Kayo naman ang makakapagsabi kung paano iyon tumutugma sa schedule at priorities ng pamilya.",
      "🤝 Room for a family conversation — Ipunin muna ang references na kailangan ninyo.",
      "Kapag pareho ang binabasa ninyong details, mas madaling marinig ang concern ng isa't isa. Hindi mo kailangang sagutin para sa kasama mo kung hindi pa kayo nakakapag-usap.",
      "Sa ganitong paraan, mas alam mo kung ano talaga ang susunod mong kailangan.",
      "Baka isang follow-up question.",
      "Baka panahon para magbasa ulit nang magkasama.",
      "Baka saka ninyo malalamang may gusto pa kayong tingnan.",
      "Hindi kailangang pare-pareho ang bilis ng bawat pamilya.",
      "Mas mahalagang naiintindihan ninyo ang dahilan ng pag-usad o paghihintay kaysa makapagbigay lang ng sagot sa nagtatanong.",
      "Confidence can start with understanding one detail better.",
      "<strong>💬 ANONG ISANG BAGAY ANG GUSTO MONG MALINAW BAGO NINYO BALIKAN ANG SAVIA?</strong>",
      "Iwan mo sa reply ang tanong. Kung family time muna ang kailangan, puwede ring sabihin mo.",
      "We can help you find the relevant Savia reference so your next conversation at home has a clearer starting point.",
      "Sa pace na kaya ninyong pag-isipan nang magkasama. 💚"
    ])
  ],
  warm: [
    ne_sv_("📐 Mukhang kasya. Bakit may kailangan pa ring tumabi?", "Layout evaluation", [
      "<strong>📐 KASYA ANG MGA GAMIT. PERO KASYA RIN BA ANG GALAW NG PAMILYA?</strong>",
      "“Dito ko ilalagay yung sewing table ni Mama.”",
      "Sa drawing, naisama mo na ang bawat mahalagang gamit ng pamilya.",
      "May mesa malapit sa bintana. May cabinet sa kabilang side. May upuan para sa kasamang gustong makipagkuwentuhan habang nananahi siya.",
      "Tapos may napansin ang kasama mo.",
      "“Paano kapag hihilahin niya yung upuan? Makakadaan ka pa ba?”",
      "Napatingin ka ulit. 🤔",
      "Kanina, puro lapad ng furniture ang binibilang mo. Ngayon, iniisip mo na ang taong gagamit.",
      "Yung tatayo para kumuha ng gunting. Yung bubukas ng cabinet. Yung batang makikitingin sa ginagawa ni Lola.",
      "Sa drawing, walang gumagalaw.",
      "Sa bahay, halos walang oras na ganoon.",
      "<img src=\"https://i.imgur.com/mYc5Uwc.jpeg\" alt=\"Furniture arrangement leaving insufficient room for family movement\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kapag furniture size lang ang na-check, madaling makaligtaan ang puwang na kailangan para gamitin ito.",
      "At kung doon kayo magkakamali ng akala, baka araw-araw may iuusog bago makaupo ang isa.",
      "May gamit na kailangang ilipat. May pagbiling kailangang pag-isipan ulit. May paboritong routine na mas mahirap pala sa bagong arrangement.",
      "Hindi iyon maliit na concern kapag parte na ng pahinga o hanapbuhay ang ginagawa sa sulok na iyon.",
      "May mga gamit na may kasamang routine at alaala. Kaya gusto mong tingnan kung paano sila magiging bahagi ng susunod na bahay. 💚",
      "Kaya sa pag-evaluate ng bahay, may isa pang magandang test: imagine the space in use.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING BASAHIN ANG FLOOR PLAN NA MAY TAONG GUMAGAMIT NITO.</strong>",
      "Piliin ang Savia floor plan na pinag-aaralan mo. Saka natin ilapat ang sewing table, cabinet, at galaw ng mga taong gagamit sa corner na iyon.",
      "<img src=\"https://i.imgur.com/Sk5v3Xv.jpeg\" alt=\"Reviewing a floor plan with furniture dimensions and movement space\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi kailangang iguhit agad ang buong bahay. Isang maselang corner muna, lalo na kung may gamit kayong kailangang maisama.",
      "That makes the layout review specific to your household.",
      "<strong>🏠 ANO ANG PUWEDE NATING SURIIN?</strong>",
      "📏 Actual dimensions — Isama ang sukat ng gamit at ang dagdag na galaw nito.",
      "Halimbawa, ang chair ay may puwestong kinatatayuan at may puwang na kailangan kapag hinihila. Kung kulang ang room measurements, iyon ang ipa-confirm.",
      "🚪 Doors and storage — Tingnan kung ano ang sabay na bubukas.",
      "Kapag bukas ang cabinet o pinto, may daraan pa ba sa arrangement na iniisip mo? Puwedeng subukan ang ibang orientation bago bumili o magpasya.",
      "🚶 Everyday movement — Sundan ang mas abalang eksena.",
      "Hindi lang kapag mag-isa si Mama. Isama ang taong may dala, may kausap, o kailangang dumaan sa parehong oras.",
      "🤝 Details worth seeing — Markahan ang hindi kayang sagutin ng drawing.",
      "For your Savia layout review, puwede nating ilista ang dimensions na kulang at ang corner na gusto mong makita in person. Mas malinaw ang viewing questions kapag may ganitong reference.",
      "Pagbalik mo sa notes, may mas specific kang basehan kaysa “parang maluwag.”",
      "Alam mo kung anong arrangement ang posibleng gumana, ano ang hindi pa malinaw, at alin ang gusto mong makita sa viewing.",
      "Mas madaling ikumpara ang options kapag pareho mong isinasama ang galaw ng pamilya.",
      "<strong>💬 MAY GAMIT BA KAYONG GUSTONG MAISAMA NA MAY SARILING ROUTINE?</strong>",
      "Ikuwento mo kung ano iyon at sino ang gagamit. Kung may measurements ka na, puwede nating gawing starting point sa Savia layout review."
    ]),
    ne_sv_("📝 Ang daming photos sa viewing. Nasagot ba yung pakay mo?", "Viewing preparation", [
      "<strong>📝 ANO ANG GUSTO MONG ALAM NA PAG-UWI MULA SA VIEWING?</strong>",
      "Pauwi na kayo nang may magtanong mula sa likod ng sasakyan.",
      "“Kasama ba yung cabinet na nakita natin?”",
      "Sumagot ka sana agad. Pero hindi ka sigurado.",
      "Naalala mo ang kulay. May photo ka ng kitchen. May video pa mula entrance hanggang sala.",
      "Yung inclusion mismo? Hindi ninyo pala naitanong.",
      "Tapos may isa pang tanong ang kasama mo.",
      "“Nasubukan mo bang tingnan kung maipapasok yung mesa natin?”",
      "Binuksan mo ulit ang gallery.",
      "Maraming magandang kuha. Pero wala yung anggulong kailangan mo. 📱",
      "<img src=\"https://i.imgur.com/uKF7x9d.jpeg\" alt=\"Buyer reviewing viewing photos with unanswered questions\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Sayang, lalo na kung nag-adjust kayo ng work schedule o nagpasama sa kamag-anak para makapunta.",
      "Hindi naman kayo nagpabaya. Madaling ma-distract kapag maraming bagong nakikita at sabay-sabay ang tanong.",
      "Pero kapag ang mahahalagang concern ay naiwan, parang may kulang pa ring pag-uusap pagdating sa bahay.",
      "Interesado ka pa rin. Hindi mo lang maipaliwanag kung nasagot ba ang dahilan ng pagpunta ninyo.",
      "At kung kailangan ulit ng visit, may oras at lakad na naman kayong paghahandaan.",
      "Yung oras na inilaan ninyo sa pagpunta, mas may pakinabang kapag alam ninyo ang gusto ninyong malaman.",
      "Sa isang maikling listahan ng sagot na gusto ninyong maiuwi. 💚",
      "<strong>💡 BAGO ANG SAVIA PARKWAY VIEWING, PUWEDE NATING IHANDA ANG MGA TANONG NA PERSONAL SA INYO.</strong>",
      "Gamitin natin ang Savia floor plan at ang gamit o arrangement na concern mo bilang reference. Isama rin ang tanong tungkol sa item na nakita mo sa dressed-up unit images.",
      "<img src=\"https://i.imgur.com/T1qoAiM.jpeg\" alt=\"Preparing a property viewing checklist and specific questions\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Your visit can have a clear purpose without becoming an overwhelming inspection.",
      "Puwedeng tatlong tanong muna, lalo na kung iyon ang talagang makakatulong sa comparison ninyo.",
      "<strong>🔎 ANO ANG MAGANDANG NASA CHECKLIST?</strong>",
      "📏 Isang importanteng sukat — Ano ang hindi mo kayang hulaan mula sa photo?",
      "Dalhin ang measurements ng furniture na may malaking epekto sa setup. Alamin kung anong eksaktong room o opening ang kailangan mong makita.",
      "🚪 Isang daanan — Saan ninyo gustong subukan ang ordinaryong galaw?",
      "Baka entrance na may dalang gamit, o puwang kapag may nakaupo sa dining area. Mas madaling tumingin kapag may eksena kang sinusundan.",
      "📋 Isang inclusion concern — Ano ang gusto mong malinaw sa actual offer?",
      "Kung may display item o finish kang napansin, hingin ang applicable written details para sa option mo. Hindi sapat ang nakitang naka-display para masabing kasama.",
      "🤝 Viewing scope — Ano ang maaari talagang makita sa napiling schedule?",
      "Before the trip, ask us which Savia unit or areas can be viewed and whether your priority concern can be checked there. Puwede ring linawin kung aling inclusions ang kailangang may written reference.",
      "Pag-uwi, hatiin ang notes sa nakita mismo at kailangan pang i-follow up.",
      "Mas madaling magkuwento sa pamilyang hindi nakasama. May sagot kang maipapakita at malinaw kung alin ang bukas pang tanong.",
      "At kung may second visit mang kailangan, alam ninyo kung bakit.",
      "<strong>💬 ANONG TANONG ANG AYAW MONG MAIUWI NANG HINDI NASASAGOT?</strong>",
      "Ano ang una mong ilalagay sa checklist? Sabihin sa reply para may malinaw nang pakay ang Savia viewing na pinagpaplanuhan ninyo."
    ]),
    ne_sv_("⚖️ Mas maikling biyahe o mas bagay na layout?", "Buyer trade-offs", [
      "<strong>⚖️ KUNG MAY KAILANGANG PAGBIGYAN, ALING COMPROMISE ANG KAYA NINYONG ULITIN?</strong>",
      "Noong Lunes, ang sabi mo, “Location muna talaga.”",
      "Na-late ka sa pag-uwi. Hindi mo naabutan ang batang gustong magpatulong sa project.",
      "Noong Miyerkules, work from home ka naman.",
      "May online meeting ka. May review ang bata. Yung kasama mo, may kailangan ding tapusin sa parehong mesa.",
      "Bigla mong nasabi…",
      "“Baka layout pala ang mas importante.”",
      "Magkaibang abala ang tumama sa iyo, pero parehong totoong bahagi ng linggo ninyo.",
      "Pero alin ang gagamitin ninyong basehan kapag pumipili na ng bahay? 🤔",
      "Kapag ang huling nakakapagod na araw ang laging masusunod, puwedeng pabago-bago rin ang sagot.",
      "Sa bahay na may mas appealing na location, baka may setup kayong kailangang pag-aralan.",
      "Sa layout na mas gusto ninyo, baka may dagdag na biyahe para sa isang kasama.",
      "<img src=\"https://i.imgur.com/BunFppg.jpeg\" alt=\"Family weighing commute convenience against home layout needs\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "At kung hindi napag-usapan kung sino ang mag-a-adjust, madaling sabihin ngayon na “kaya naman.”",
      "Iba ang pakiramdam kapag ilang buwan mo nang inuulit ang adjustment.",
      "Lalo na kung ikaw lang pala ang kailangang umalis nang mas maaga, magligpit nang mas madalas, o maghanap ng tahimik na puwesto.",
      "Hindi kailangang may isang preference na mas tama para sa lahat.",
      "Ang mahalaga, malinaw kung sino ang apektado at gaano kadalas.",
      "Your best trade-off depends on the week your family actually lives. 💚",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING PAGTABIHIN ANG LOCATION AT LAYOUT GAMIT ANG IISANG LINGGO.</strong>",
      "Para sa Savia option mo, ipagtabi natin ang available floor plan at ang route mula Brgy. Sanja Mayor, Tanza, gamit ang actual workdays at school routine ninyo.",
      "<img src=\"https://i.imgur.com/PH3ircp.jpeg\" alt=\"Comparing location and layout against the family weekday routine\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi sapat na okay ang isang feature kung hindi pa natin alam ang epekto ng kapalit nito.",
      "Puwede nating gawing konkreto ang comparison bago kayo maglaan ng mas malaking oras sa susunod na hakbang.",
      "<strong>🗓️ ANONG MGA TANONG ANG MAKAKATULONG?</strong>",
      "📍 Frequency — Ilang araw talaga ang biyahe?",
      "I-check ang route mula sa location ng Savia ayon sa regular destinations at oras ninyo. Isama rin ang kasama mong maaaring iba ang schedule.",
      "🏠 Overlap — Gaano kadalas sabay ginagamit ang space?",
      "Sa available floor plan, ilagay ang work, study, at family activities sa oras na pinakanagsasabay. Markahan ang dimensions na kulang para sa arrangement.",
      "🔄 Workarounds — Ano ang realistic na kaya ninyong baguhin?",
      "May furniture bang puwedeng ilipat? May route bang kailangang subukan? Ihiwalay ang posibleng adjustment sa bagay na inaasahan lang ninyong magiging madali.",
      "🤝 Shared agreement — Sino ang komportable sa compromise?",
      "We can clarify the Savia layout and location references for that comparison. Pagkatapos, pakinggan ang taong sasalo ng adjustment: komportable ba siya sa araw-araw na kapalit?",
      "Mas madaling pag-usapan ang trade-off kapag may halimbawa at schedule.",
      "Hindi “mas gusto ko lang ito.” Kundi “ito ang epekto sa araw natin, at ito ang kaya nating paghandaan.”",
      "May option na maaaring manatili sa shortlist. May tanong ding kailangan pa bago kayo makapili.",
      "Parehong useful na resulta iyon.",
      "<strong>💬 ALING DALAWANG PRIORITY ANG PARANG NAGHIHILAHAN SA DESISYON NINYO?</strong>",
      "Sa reply, pagtabihin ang dalawang priority at kung sino ang pinakaapektado. Doon natin itapat ang Savia location o layout details na makakatulong sa pagtimbang."
    ]),
    ne_sv_("💸 May budget na. Bakit alangan pa rin ang unang buwan?", "Budget planning", [
      "<strong>💸 HINDI LANG MAGKANO. MAHALAGA RIN KUNG KAILAN KAILANGAN ANG PERA.</strong>",
      "Nilagyan mo na ng total ang budget page. Saka mo binuksan ang calendar.",
      "“Mukhang kaya naman,” sabi ng kasama mo.",
      "May inilaan kayong budget. Naalala mo pa kung ilang buwang pinag-ipunan ang bahagi noon.",
      "Pero habang nilalagyan mo ng petsa ang mga gastos, may napansin ka.",
      "May renta pang dapat bayaran. May school expense sa kaparehong linggo. At may sarili kayong ihahanda kung matutuloy ang paglipat sa tamang panahon.",
      "Biglang iba ang dating ng total.",
      "Hindi dahil nagbago ang gusto ninyo sa bahay.",
      "Kundi dahil hindi naman sabay-sabay dumarating ang pera, at hindi rin puwedeng ipagpaliban ang lahat ng bills. 📆",
      "<img src=\"https://i.imgur.com/T0iQXFA.jpeg\" alt=\"Family concerned about property payments and household bills\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kapag isang highlighted figure lang ang hawak mo, madaling maisip na iyon na ang kailangan sa umpisa.",
      "Pero paano kung ibang payment phase pala iyon? Paano kung may amount pang kailangan mong linawin bago makabuo ng calendar?",
      "Kung kulang ang breakdown, mahirap malaman kung alin ang dapat available agad at alin ang mas huli pa.",
      "Puwedeng maagang bumili ng gamit na kaya pa sanang hintayin.",
      "O magtabi para sa maling buwan, tapos mabigla kapag may petsang hindi ninyo naisama sa usapan.",
      "Ang bigat isipin, lalo na kung gusto mong protektahan ang budget para sa pang-araw-araw ng pamilya.",
      "That concern deserves a clear breakdown, not a rushed answer.",
      "Mas nakakahinga ka kapag alam mong may lugar sa plano ang bahay at ang mga responsibilidad na hindi ninyo puwedeng kalimutan. 💚",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING SIMULAN ANG BUDGET REVIEW SA CURRENT COMPUTATION PARA SA SPECIFIC OPTION.</strong>",
      "Yung computation para sa Savia option mo ang magiging reference natin sa pag-aayos ng initial amounts at kasunod na payment dates, kasama ang details na kailangan pang kumpirmahin.",
      "<img src=\"https://i.imgur.com/JNki7Gv.jpeg\" alt=\"Planning property payment dates alongside household expenses\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi tayo mag-a-assume na pareho ang lahat ng options o na final na ang sample na nakita online.",
      "The aim is to give your family a clearer planning reference.",
      "<strong>📝 PAANO NATIN AAYUSIN ANG MGA HALAGANG PAGHAHANDAAN?</strong>",
      "💰 Initial amounts — Alamin kung ano ang kailangan sa bawat relevant step.",
      "Itanong kung para saan ang bawat amount, kailan ito applicable, at anong conditions ang kasama. Mas malinaw ito kaysa pagsama-samahin sa isang total.",
      "🗓️ Payment dates — Itapat sa totoong calendar ninyo.",
      "Isama ang regular bills at kung kailan pumapasok ang income. Makikita kung amount o timing ang dapat pag-usapan nang mas mabuti.",
      "📦 Your own expenses — Ihiwalay ang personal na plano sa property charges.",
      "Moving, furniture, o ibang household preparations: lagyan ng sarili ninyong estimates para hindi mapagkamalang kasama sa quote o kailangan agad.",
      "🔎 Open items — Markahan ang hindi pa confirmed.",
      "Bring the Savia computation into the budget discussion. Puwede nating ituro ang figures, fees, o dates na kailangan pang i-check bago mo sila ilagay sa household calendar.",
      "Kapag malinaw ang pagkakahiwalay, mas madaling malaman kung saan komportable at saan kailangan pang mag-adjust.",
      "May basehan kayong pag-usapan ang affordability nang hindi kinakalimutan ang kasalukuyang buhay ninyo.",
      "At kung hindi pa akma sa budget ngayon, makikita kung aling bahagi ang dahilan.",
      "<strong>💬 ANONG BUWAN O UNANG BAYAD ANG GUSTO MONG MALINAWAN?</strong>",
      "Banggitin ang Savia option at ang buwang gusto mong paghandaan. Makakatulong iyon para maitapat ang tanong mo sa relevant amounts at dates sa computation."
    ]),
    ne_sv_("🧾 Yung monthly sa screenshot, ano ang basehan?", "Financing considerations", [
      "<strong>🧾 MUKHANG KAYA ANG MONTHLY. PAREHO BA ANG MGA CONDITIONS NA INIISIP NINYO?</strong>",
      "“Ito, pasok sa plano natin.”",
      "Ipinakita mo sa kasama mo ang screenshot ng isang monthly figure.",
      "Natuwa siya. Matagal na rin ninyong gustong maintindihan kung anong budget ang kailangan para sa sariling bahay.",
      "Isinulat niya ang amount sa budget notes, katabi ng regular na household bills.",
      "Tapos may tanong siyang hindi mo inaasahan.",
      "“Ganito na ba hanggang matapos? Kailan magsisimula?”",
      "Binalikan mo ang caption.",
      "May maliliit pang detalye sa ibaba na hindi ninyo nabasa nang maayos.",
      "Sample computation pala ang tinitingnan ninyo. Hindi pa malinaw kung anong payment phase, financing assumptions, o exact option ang gamit. 🤔",
      "<img src=\"https://i.imgur.com/gjHtfQT.jpeg\" alt=\"Buyer questioning the assumptions behind an advertised monthly payment\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi naman ibig sabihing mali ang figure.",
      "Pero kulang pa ang alam ninyo para gamitin iyon na parang final na household commitment.",
      "Kapag ang isang sample ay nailagay agad sa monthly budget, puwedeng mabuo ang plano sa assumptions na hindi ninyo napag-usapan.",
      "Baka ibang start date ang inaasahan ng kasama mo.",
      "Baka ibang term o phase ang nasa isip mo.",
      "At habang mas nagiging totoo ang plano, mas mahirap amining hindi pa ninyo alam kung alin ang puwedeng magbago.",
      "Sayang ang pag-aalala kung puwede namang himayin ang computation bago ito gamiting basehan.",
      "Kasi ang hinahanap ninyo ay hindi lang magandang monthly number.",
      "Gusto ninyong maintindihan kung ano ang magiging kahulugan nito sa buhay ninyo. 💚",
      "Understanding the assumptions helps you ask better questions about affordability.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING BASAHIN ANG FIGURE KASAMA ANG FINANCING DETAILS NITO.</strong>",
      "Yung Savia computation o screenshot na pinanggalingan ng monthly figure ang magandang ilabas sa review, para pareho nating nakikita ang amount at accompanying details.",
      "Puwedeng ipa-explain kung paano nabuo ang amount, anong period ang tinutukoy, at alin ang subject pa sa confirmation o applicable approval.",
      "<img src=\"https://i.imgur.com/FEHC6z7.jpeg\" alt=\"Reviewing payment breakdown and financing assumptions\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi kailangang hulaan mula sa isang line lang.",
      "<strong>🔎 ANONG MGA DETALYE ANG WORTH LINAWIN?</strong>",
      "🏠 The exact option — Para sa anong home reference ang computation?",
      "Tiyaking pareho ang tinutukoy ninyo bago magkumpara. Magkaibang options o dated references can lead to different assumptions.",
      "🗓️ Payment phases — Saan nagsisimula at nagtatapos ang figure?",
      "Alamin kung anong stage ang covered, anong kasunod ang nakasaad, at aling dates ang confirmed. Mas madaling magplano kapag malinaw ang sequence.",
      "📋 Financing assumptions — Ano ang ginamit na basehan?",
      "Itanong ang applicable term, rate assumptions, at iba pang conditions na nasa reference. Alamin din kung may evaluation o approval na kailangan bago maituring na applicable sa iyo ang actual terms.",
      "🤝 Things that may change — Alin ang estimate at alin ang may current confirmation?",
      "Ask us to walk through the assumptions shown in the Savia computation. Kung may tanong na kailangan ng relevant financing provider, ilista natin iyon nang malinaw para sa follow-up.",
      "Kapag may malinaw nang explanation, mas madali mong maipapakita sa kasama mo ang buong picture.",
      "Hindi lang “ito ang nakita kong hulog.” May paliwanag ka kung ano ang sakop at ano ang hindi pa final.",
      "Mas may saysay din ang comparison sa ibang option kapag pareho ang terms na pinagtatabi.",
      "<strong>💬 MAY MONTHLY FIGURE KA BANG GUSTONG MAINTINDIHAN NANG BUO?</strong>",
      "Aling line ang gusto mong ipa-explain: monthly amount, start date, o financing condition? Ituro iyon sa reply kasama ng reference para focused ang computation review."
    ]),
    ne_sv_("🔎 Parehong model sa dalawang post. Pareho rin bang option?", "Inventory and availability", [
      "<strong>🔎 BAGO MA-IN LOVE SA SCREENSHOT, ALAM BA NATIN KUNG ALING UNIT ANG TINUTUKOY?</strong>",
      "May ipinasa kang property post sa family chat.",
      "“Ito yung sinabi ko sa inyo.”",
      "Maya-maya, may reply ang kapatid mo na may kasamang ibang screenshot.",
      "“Ito rin ba? Bakit iba yung details?”",
      "Parehong model ang pangalan. Magkahawig ang photos.",
      "Pero magkaiba ang caption at may figure sa isa na wala sa kabila.",
      "Tiningnan mo ang dates. Yung unang screenshot, matagal na palang nasa phone mo.",
      "Ngayon, kailangan ninyong pagtugmain ang details bago magpatuloy ang family chat. 📱",
      "Yung home option bang iniisip mo ay iyon mismo ang tinutukoy ng bagong post?",
      "Current pa ba ang status? Aling details ang para sa exact unit at alin ang general model information lang?",
      "<img src=\"https://i.imgur.com/QUQJ8vm.jpeg\" alt=\"Buyer comparing property posts with conflicting details\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kapag puro photos ang reference, madaling mapag-usapan ang magkaibang options na parang iisa.",
      "Yung kasama mo, baka yung lumang figure ang inaasahan.",
      "Ikaw, baka yung bagong caption ang sinusundan.",
      "At kung magplano kayo ng viewing o budget mula sa hindi pa na-check na reference, puwedeng magkaiba ang magiging expectation ninyo.",
      "Nakakadismaya kapag nakapaglaan na ng oras at saka pa lang nalaman na ibang option pala ang pinag-usapan.",
      "Hindi naman kailangang mawala ang excitement.",
      "Mas masarap lang magplano kapag alam mong pareho ang tinutukoy ninyong lahat. 💚",
      "Clear identification makes the rest of the comparison more useful.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IPA-CHECK ANG SPECIFIC OPTION BAGO MAGDAGDAG NG PLANO.</strong>",
      "Kung may post o screenshot kang gustong balikan, gamitin natin iyon bilang reference sa inquiry.",
      "For that Savia inquiry, puwede nating pagtugmain ang model, unit reference kung mayroon, at dated computation. Saka alamin ang current information at kung ano ang hindi pa confirmed.",
      "<img src=\"https://i.imgur.com/IVZFvJf.jpeg\" alt=\"Clarifying the exact property option and current availability\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi sapat na pareho ang model name para ipagpalagay na pareho rin ang applicable details o status.",
      "<strong>📌 ANO ANG MAKAKATULONG SA MAS MALINAW NA CHECK?</strong>",
      "🏠 Model and unit reference — Ibigay ang identifier kung mayroon.",
      "Kung wala sa post, puwedeng itanong kung aling option ang tinutukoy. Mas madaling maiugnay ang tamang floor plan, computation, at status kapag malinaw ito.",
      "📱 Source and date — Isama kung saan mo nakita ang details.",
      "Makakatulong ang screenshot o post reference para makita kung may lumang impormasyon na kailangang palitan sa notes ninyo.",
      "🔎 Current status — Alamin kung ano ang verified sa oras ng inquiry.",
      "Kung may interest ka sa specific unit, hingin ang current confirmation. A past post or previous conversation does not establish present availability.",
      "💚 What you liked — Sabihin kung bakit iyon ang binalikan mo.",
      "Kung may nagbago sa status, mas may basehan ang pag-uusap tungkol sa ibang option, kung mayroon, na maaari mong suriin gamit ang parehong requirement.",
      "Kapag natukoy na ang tamang reference, may maikling update ka nang maipapasa sa family chat.",
      "“Ito ang exact reference natin. Ito ang current information. Ito naman ang hindi pa confirmed.”",
      "Mas kaunti ang hula at mas malinaw kung anong detail ang gagamitin sa comparison.",
      "Hindi rin kailangan mag-viewing agad para lang malaman kung pareho ang tinutukoy ninyo.",
      "<strong>💬 MAY DALAWANG SAVIA POSTS KA BANG GUSTONG IPAGTUGMA?</strong>",
      "Ipakita sa reply ang dalawang references na hindi nagtutugma. Sabihin kung status, figure, o layout detail ang gusto mong ipa-check para iisa ang basehan ng susunod ninyong plano."
    ]),
    ne_sv_("🎒 Okay ang weekend trip. Paano ang umagang may hatid?", "Everyday accessibility", [
      "<strong>🎒 ISANG DESTINATION LANG ANG NASA MAPA. ILANG STOP ANG NASA TOTOONG UMAGA NINYO?</strong>",
      "Magaan ang biyahe noong Sabado.",
      "Walang hinahabol na school bell. Walang kailangang ihatid bago pumasok. Nakaupo kayong nagkukuwentuhan habang tinitingnan ang lugar.",
      "Pag-uwi, sabi mo, “Mukhang manageable naman.”",
      "Pero noong Lunes, ibang sequence ang nangyari.",
      "May batang kailangang maihatid. May gamit na dapat ibaba sa kamag-anak. May transfer ka pa bago makarating sa trabaho.",
      "At sa pag-uwi, iba naman ang oras ng sakay mo.",
      "Naalala mo tuloy ang home option na pinag-aaralan ninyo.",
      "“Kung doon tayo manggagaling, paano kaya ang buong araw?” 🤔",
      "Yung bahay-to-work route pala ay isang bahagi lang ng buong araw na kailangan mong buuin.",
      "May mga stop na hindi puwedeng laktawan. May taong naghihintay sa oras ng sundo. May kasama kang iba ang ruta at hindi laging puwedeng sumabay.",
      "<img src=\"https://i.imgur.com/4CtM6HH.jpeg\" alt=\"Family managing school drop-offs and weekday travel\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kung weekend experience lang ang gagawing basehan, may mahahalagang bahagi ng routine na puwedeng hindi maisama.",
      "At kapag nagbago ang isang stop, puwedeng domino effect na.",
      "Mas maagang gising. Ibang hatian ng hatid. Dagdag na paghihintay para sa kasamang hindi pa dumarating.",
      "Walang masama sa pag-adjust, basta naiintindihan ninyo kung ano ang ina-adjust.",
      "Kasi ang location na practical para sa pamilya ay dapat tingnan kasama ng mga taong babiyahe araw-araw. 💚",
      "A useful accessibility check follows your whole routine, not just one pleasant trip.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING GAMITIN ANG ACTUAL WEEKDAY STOPS NINYO BILANG GUIDE.</strong>",
      "Magsimula sa Savia Parkway sa Brgy. Sanja Mayor, Tanza at sa regular destination na kailangan mong puntahan.",
      "Saka idagdag ang hatid, sundo, transfer, o lakad na totoong bahagi ng araw ninyo.",
      "<img src=\"https://i.imgur.com/7tBwhT9.jpeg\" alt=\"Checking property access against the full weekday route\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi tayo magtatakda ng travel time na wala pang actual na basehan.",
      "<strong>📍 ANO ANG DAPAT KASAMA SA ROUTE REVIEW?</strong>",
      "🚌 Complete sequence — Isulat ang bawat hindi puwedeng mawala na stop.",
      "Kung may school bago work, iyon ang i-check. Kung may hiwalay na pickup sa hapon, isama rin para makita ang epekto sa schedule.",
      "🕒 Relevant hours — Tingnan ang biyahe sa oras na kailangan mo.",
      "Magkaiba ang papasok at pauwi. Puwede ring magkaiba ang conditions depende sa araw, kaya lagyan ng context ang sarili ninyong observations.",
      "🚶 Transfers and walking — Isama ang pagitan ng mga sakay.",
      "Waiting time, last-mile access, at dalang gamit can affect whether a route feels manageable, lalo na kapag may kasamang bata.",
      "🤝 Other family routes — Pakinggan ang kasama mong ibang destination.",
      "Start with Savia’s location in Brgy. Sanja Mayor, Tanza and ask us for available access information. Saka i-check ang transport at actual conditions para sa bawat stop sa weekday ninyo.",
      "Makikita sa kumpletong sequence kung saang stop gumagaan ang biyahe at saan kailangan pang magtanong o sumubok.",
      "May mas malinaw kayong pag-uusapan kaysa “mabilis naman noong pumunta tayo.”",
      "At kung may alternate route, alam ninyo kung anong oras at sitwasyon ito dapat subukan.",
      "<strong>💬 ANONG STOP ANG KAILANGANG LAGING KASAMA SA BIYAHE MO?</strong>",
      "Ilista sa reply ang stop na hindi puwedeng mawala, kasama ang usual schedule. Gamitin natin iyon sa location questions mo tungkol sa Savia, bago ka magbase sa weekend trip lang."
    ]),
    ne_sv_("🌳 Magandang amenity. Kailan ninyo talaga magagamit?", "Amenities and usage", [
      "<strong>🌳 NASA BROCHURE ANG SHARED SPACE. NASA ROUTINE NINYO RIN BA?</strong>",
      "“Diyan tayo pupunta tuwing hapon,” sabi ng bata habang nakatingin sa larawan.",
      "Napangiti ka. Ang sarap isipin ng konting outdoor time pagkatapos ng school.",
      "Yung kasama mo naman, naisip ang araw na puwede kayong maglakad at magkuwentuhan nang walang TV sa background.",
      "Pero may praktikal kang tanong.",
      "“Sino ang sasama kapag may ginagawa pa ako?”",
      "Sandaling tumahimik ang usapan.",
      "Kasi maganda ang idea, pero may dinner na kailangang ihanda. May homework pa. May adult na hindi laging libre sa oras na gusto ng bata.",
      "At hindi pa ninyo alam ang actual na daan, current access, o applicable rules ng space na tinitingnan.",
      "<img src=\"https://i.imgur.com/M6PyjOy.jpeg\" alt=\"Family questioning how amenities fit their daily schedule\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Kapag isang magandang photo lang ang hawak, madaling isama ang amenity bilang siguradong bahagi ng araw ninyo.",
      "Puwedeng masobrahan ang bigat nito sa comparison.",
      "Tapos saka malalaman na ibang schedule o arrangement pala ang kailangan para magamit ninyo nang maayos.",
      "Nakakapanghinayang kung naging malaking dahilan ito sa preference ninyo pero hindi pa ninyo nasuri kung paano ito babagay sa pamilya.",
      "Hindi naman kailangang araw-araw magamit ang isang shared space para magkaroon ng halaga.",
      "May ibang bigat ang isang shared space kapag nakikita mo kung kailan talaga kayo makakapaglaan ng oras para rito. 💚",
      "The most useful amenity is one you understand in the context of your own life.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING TINGNAN ANG SHARED SPACES AYON SA ACTUAL NA PAGGAMIT NINYO.</strong>",
      "Kung Sandbox &amp; Playground Park o Children’s Park &amp; Dog Park ang nakakuha ng interest mo sa Savia welcome information, puwede nating doon itutok ang usage questions ninyo.",
      "Pagkatapos, suriin natin ang details na mahalaga para sa ordinaryong linggo ninyo.",
      "<img src=\"https://i.imgur.com/2BEaYxe.jpeg\" alt=\"Evaluating shared spaces against realistic family usage\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Puwedeng playground ang gusto mong malaman. Puwede ring available shared outdoor space na gusto ninyong mas maintindihan bago isama sa comparison.",
      "<strong>🔎 ANONG MGA TANONG ANG MAGPAPALINAW SA BENEFIT?</strong>",
      "🧒 Intended use — Sino ang gagamit at anong activity?",
      "Kung may batang sasamahan, isipin ang edad at supervision na kailangan. Kung family walk, isipin kung sino ang sasabay at anong oras.",
      "📍 Getting there — Ano ang daan mula sa home option ninyo?",
      "Tingnan ang relevant location details at alamin kung ano pa ang dapat makita. Huwag muna ipagpalagay ang actual ease of access mula sa illustration lang.",
      "🗓️ Status and rules — Ano ang current na information?",
      "For the Savia shared space you have in mind, itanong sa amin ang current status, access, at applicable usage details. Ihiwalay muna ang hindi pa confirmed bago ninyo ito isama sa routine.",
      "🤝 A realistic schedule — Paano ito papasok sa linggo ninyo?",
      "Kung may adult na sasama, isama ang oras niya sa plano. Mas madaling timbangin ang benefit kapag ang buong activity, pati pagpunta at pagbalik, ay naiisip ninyo.",
      "Kapag may sagot, mas makatarungan ang comparison sa ibang home option.",
      "Hindi ka lang nagbibilang ng amenities. Tinitingnan mo ang posibleng silbi ng bawat isa para sa inyo.",
      "May mas malinaw ka ring maipapaliwanag sa batang excited o sa kasamang gusto pang magtanong.",
      "<strong>💬 ALING SAVIA SHARED SPACE ANG GUSTO NINYONG MAS MAINTINDIHAN?</strong>",
      "Aling activity ang gusto mong maisingit sa linggo ninyo? Banggitin ang Savia space sa reply para iyon ang ipa-check natin ayon sa actual na paggamit na iniisip ninyo."
    ]),
    ne_sv_("🏠 Dalawang layout, dalawang paborito. Alin ang uubra?", "Comparing options", [
      "<strong>🏠 PAREHO MONG GUSTO ANG DALAWANG FLOOR PLAN. PAREHO BA ANG TEST NA GINAGAMIT MO?</strong>",
      "May dalawang larawan sa mesa at magkaiba kayo ng tinuturo.",
      "“Dito, maganda yung puwesto ng dinner natin.”",
      "“Pero dito, parang mas okay yung desk.”",
      "Sa unang layout, ini-imagine mo ang birthday lunch kasama ang mga kamag-anak.",
      "Sa pangalawa, ordinaryong workday ang nasa isip ng kasama mo.",
      "Parehong mukhang may magandang dahilan.",
      "Pero kapag tinanong kung alin ang mas bagay sa inyo, bumabalik lang kayo sa kung anong unang nagustuhan.",
      "Baka kaya pareho silang panalo sa usapan ay dahil magkaiba ang hinihingi ninyo sa bawat isa.",
      "Mahirap dahil magkaibang eksena ang ipinapasa mo sa bawat isa. 🤔",
      "<img src=\"https://i.imgur.com/zihw8na.jpeg\" alt=\"Family choosing between two layouts with different advantages\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Sa isa, walang work call habang may naghahanda ng pagkain.",
      "Sa kabila, hindi kasama sa imagination ang cabinet na kailangan ninyong dalhin.",
      "Kapag magkaiba ang test, madaling mas lumitaw ang strengths kaysa ang kasamang adjustment.",
      "At kung doon ibabase ang preference, puwedeng may makaligtaang concern na araw-araw palang mararamdaman.",
      "Yung paboritong puwesto ng desk ay maaaring may kapalit na dining arrangement.",
      "Yung magandang setup para sa bisita ay baka ibang usapan kapag ordinaryong Martes at may school project sa mesa.",
      "Wala namang masama sa alinman.",
      "Gusto mo lang malaman kung aling compromise ang mas akma sa buhay ninyo, bago kayo mas mapalapit sa isang choice. 💚",
      "A fair layout comparison uses the same family, furniture, and busy hour.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IPAGTABI ANG DALAWANG OPTIONS GAMIT ANG IISANG ARAW NINYO.</strong>",
      "Ilatag ang dalawang Savia floor plans at tiyaking tama ang reference para sa bawat option. Dito natin makikita kung alin ang mas bagay sa parehong furniture at busy hour ninyo.",
      "Saka natin ilapat ang parehong furniture, activities, at priorities.",
      "<img src=\"https://i.imgur.com/qORDbGf.jpeg\" alt=\"Comparing floor plans with the same furniture and daily activities\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Hindi kailangan pumili sa unang tingin. Ang unang goal ay makita ang meaningful differences.",
      "<strong>📋 ANO ANG GAGAMITIN NATING PAREHONG BASEHAN?</strong>",
      "🪑 Your actual furniture — Ipasok ang parehong importanteng gamit.",
      "Kung dala ninyo ang mesa o work desk, gamitin ang parehong measurements sa dalawang plans. Markahan kung may dimension pang kailangang kumpirmahin.",
      "🕒 Your busiest hour — Isama ang activities na nagsasabay.",
      "Work call, homework, paghahanda ng pagkain: sundan kung saan pupuwesto at dadaan ang bawat tao sa parehong oras.",
      "🔄 Daily adjustments — Bilangin ang kailangang baguhin sa routine.",
      "May gamit bang laging ililipat? May taong laging hihintay? Tingnan kung alin ang komportable ninyong tanggapin at alin ang tunay na concern.",
      "🤝 Verified details — Panatilihing malinaw ang hindi pa alam.",
      "We can review those Savia plans with you and list the measurements or option-specific details still missing. Mas madaling tukuyin kung anong concern ang kailangang makita sa viewing.",
      "Pagkatapos ng parehong test, baka mas malinaw na kung aling layout ang mas kaunti ang kailangang pagbigyan sa araw ninyo.",
      "O baka may isang sukat lang na kailangan pa bago kayo makapagdesisyon kung alin ang susunod na titingnan.",
      "Parehong may direction iyon.",
      "Mas madali ring pakinggan ang kasama mo kapag pareho ang sitwasyong tinutukoy ninyo.",
      "<strong>💬 ALING DALAWANG SAVIA LAYOUTS ANG NASA SHORTLIST NINYO?</strong>",
      "Ipadala ang dalawang references at ilarawan ang pinakaabalang oras sa bahay. Iyon ang gagamitin nating parehong test sa Savia layout comparison."
    ]),
    ne_sv_("📍 Kung bibisita kayo, sino ang may gustong makita?", "Preparing for a guided viewing", [
      "<strong>📍 IISANG VIEWING ANG LAKAD NINYO. PAREHO BA ANG PAKAY NG MGA SASAMA?</strong>",
      "Sa wakas, may araw na nagtugma ang calendars ninyo.",
      "Naisip mong magandang pagkakataon para makita ang home option na ilang beses na ninyong pinag-uusapan.",
      "“Pwede tayong pumunta,” sabi ng kasama mo.",
      "Ikaw, gusto mong maintindihan ang room arrangement.",
      "Siya, gustong makita kung paano ang paglapit sa property at anong parte ang relevant sa biyahe ninyo.",
      "Si Nanay naman, kung sasama, may tanong tungkol sa ordinaryong galaw sa loob.",
      "Tatlong tao. Tatlong mahalagang concern. 🏠",
      "Kapag “tingin lang tayo” ang buong plano, puwedeng may isang masagot at may dalawang maiwan.",
      "Baka maubos ang oras sa general tour at photos.",
      "Baka pag-uwi, may kasamang tahimik dahil hindi niya nakita ang dahilan kung bakit siya sumama.",
      "<img src=\"https://i.imgur.com/aW4SMyc.jpeg\" alt=\"Family concerned about unanswered questions during a viewing\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Sayang ang pagkakataong pare-pareho sana kayong may mapagbasehan.",
      "Lalo na kung mahirap pagsabayin ang work, family schedules, at biyahe.",
      "Hindi naman kailangang gawing komplikado ang pagbisita.",
      "Pero mas sulit kapag may malinaw na pakay at alam ninyo kung ano talaga ang maaaring makita sa schedule ninyo.",
      "Yung hindi kayo umaasa sa part na hindi pa pala accessible o sa unit na hindi naman kasama sa viewing arrangement.",
      "Mas sulit ang pagpunta kung bawat sasama ay may malinaw na maikukuwento pag-uwi, lalo na tungkol sa concern niya. 💚",
      "You have something specific to discuss because each person's question had a place in the visit.",
      "<strong>💡 PUWEDE NATING IHANDA ANG SAVIA PARKWAY GUIDED VIEWING AYON SA MGA CONCERN NINYO.</strong>",
      "Kung may layout o space kayong gustong makita, sabihin natin bago mag-finalize ng lakad.",
      "Let’s match your Savia viewing request to the floor plan or space your family wants to understand. Iche-check kung anong unit o areas ang maaaring makita sa preferred schedule ninyo.",
      "<img src=\"https://i.imgur.com/3picY1P.jpeg\" alt=\"Preparing a guided viewing around each family member’s questions\" width=\"536\" style=\"display:block;width:100%;max-width:536px;height:auto;margin:18px auto;border:0;border-radius:8px;\">",
      "Mas madaling maghanda kapag malinaw din kung alin ang kayang sagutin sa visit at alin ang kailangan ng written follow-up.",
      "<strong>🗓️ ANO ANG MAGANDANG PAG-USAPAN BAGO MAG-SCHEDULE?</strong>",
      "🏠 Your chosen reference — Anong home option ang gusto ninyong maintindihan?",
      "Ibigay ang floor plan o model reference para mas malinaw kung anong layout concern ang relevant sa tour.",
      "👨‍👩‍👧 Each person's priority — Ano ang dapat makita ng bawat sasama?",
      "Puwedeng isang tanong bawat isa. Mas madaling ma-focus ang oras kaysa sabay-sabay na isipin ang lahat habang nasa lugar na.",
      "🔎 Available viewing scope — Ano ang maaaring suriin sa napiling araw?",
      "Ipa-check ang areas, arrangements, at any limits sa actual visit. Kung may hindi makikita, alamin kung anong reference ang puwedeng hingin.",
      "📝 A useful take-home note — Ano ang gusto ninyong may sagot pagkatapos?",
      "Paghiwalayin ang nakita, hindi pa nakita, at kailangan pang kumpirmahin. Mas madaling balikan ang findings nang hindi umaasa sa memory ng bawat isa.",
      "Hindi kailangang may final decision sa araw ng viewing.",
      "Ang mahalaga, mas naiintindihan ninyo ang option at ang natitirang tanong ng pamilya.",
      "May dahilan ang susunod na usapan, whether you want to review further or consider another step.",
      "<strong>💬 MAY ARAW BA KAYONG GUSTONG IPA-CHECK PARA SA GUIDED VIEWING?</strong>",
      "May preferred day na kayo? Banggitin iyon kasama ng tanong ng bawat sasama, para ma-check ang Savia viewing arrangement ayon sa pakay ng pamilya ninyo."
    ])
  ],
  hot: [
    ne_sv_("🤝 Isang tanong na lang ba ang paulit-ulit ninyong binabalikan?", "Resolving remaining concerns", [
      "<strong>🤝 GUSTO NINYO ANG OPTION. ANONG CONCERN ANG HINDI PA NABIBIGYAN NG MALINAW NA SAGOT?</strong>",
      "“Okay naman sa akin,” sabi ng kasama mo habang nakatingin sa floor plan.",
      "Napangiti ka. Ilang gabi na rin ninyong pinag-uusapan ang bahay na ito.",
      "Pero bago maisara ang notebook, may kasunod siya.",
      "“Yung tanong lang natin sa timing, ano na nga ulit ang sagot?”",
      "Binalikan mo ang conversation sa phone.",
      "May computation. May screenshot. May naaalala kang explanation, pero hindi ka sigurado kung para iyon sa exact option na nasa notes ninyo.",
      "Kaya ang nasabi mo lang…",
      "“I-check ko ulit.”",
      "Lumipas ang isang araw. Pagbalik sa usapan, parehong concern pa rin ang bumungad.",
      "Hindi na ninyo kailangan ng panibagong overview ng buong property.",
      "Alam ninyo kung bakit kayo interesado.",
      "Pero yung isang kulang na sagot, sapat para hindi kayo maging komportable sa susunod na step. 🤔",
      "Kapag pinilit lampasan, dala pa rin ninyo ang pag-aalinlangan.",
      "Kapag puro dating screenshot ang binabalikan, baka wala ring bagong linaw.",
      "At nakakapagod ipaliwanag sa isa't isa na gusto ninyo naman, pero hindi pa kayo kampante.",
      "Yung isang sagot na wala pa, siya ring paulit-ulit na nagpapahinto sa plano ninyo.",
      "Hindi dahil imposible ang concern.",
      "Kundi dahil hindi pa ito naitatanong nang specific, gamit ang tamang reference.",
      "You deserve an answer you can explain at home, not one you have to guess from memory. 💚",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING ITUTOK ANG USAPAN SA NAIWANG CONCERN.</strong>",
      "Dalhin ang option, quote, o floor plan na tinutukoy ninyo at ang mismong tanong na bumabalik.",
      "Gawin natin iyong malinaw na agenda ng consultation: isang concern, tamang Savia reference, at konkretong follow-up kung kailangan.",
      "Whether it is the Savia floor plan, computation, or option status, puwede nating suriin ang reference na may kaugnayan sa concern ninyo at tukuyin ang kailangan pang kumpirmahin.",
      "Hindi kailangang ulitin ang buong search para makakuha ng isang mahalagang sagot.",
      "<strong>📌 PAANO NATIN GAGAWING MAS USEFUL ANG FOLLOW-UP?</strong>",
      "🏠 Identify the option — Tiyaking iisang home reference ang pinag-uusapan.",
      "Kung may unit identifier o dated computation, isama para mas malinaw kung anong details ang applicable.",
      "💬 Name the concern — Sabihin kung anong epekto nito sa plano ninyo.",
      "Timing ba ng payment? Layout arrangement? O condition na hindi pa ninyo maintindihan? Mas madaling sagutin kapag alam kung bakit mahalaga.",
      "📝 Keep the answer clear — Ihiwalay ang current information sa pending check.",
      "Kung may kailangang written reference, hingin iyon. Kung wala pang confirmation, dapat malinaw din kung anong follow-up ang kailangan.",
      "🤝 Choose the next action — Pag-usapan kung ano ang may sense pagkatapos.",
      "Kung layout concern ang naiwan, ipa-check ang viewing na makakatulong. Kung figures o terms, hingin ang relevant written detail. Piliin ang hakbang na direktang sasagot sa tanong ninyo.",
      "Ang goal ay may maibalik kang bagong linaw sa pamilya.",
      "Hindi lang isa pang screenshot na walang paliwanag.",
      "Mas may confidence kayong magpasya sa susunod na hakbang kapag alam ninyo kung ano ang nasagot at ano ang hindi pa.",
      "<strong>💬 TAPUSIN NATIN ITO: “INTERESADO KAMI, PERO GUSTO MUNA NAMING MALAMAN…”</strong>",
      "Kumpletuhin iyon sa reply, kasama ang Savia reference at oras na convenient ka para sa maikling consultation. Ituon natin ang usapan sa sagot na kailangan ninyong dalhin sa pamilya."
    ]),
    ne_sv_("💰 Gusto mong umusad. Aling bayad ang nagpapahinto?", "Financial hesitation", [
      "<strong>💰 MAY GUSTO KANG BAHAY. MAY BUWAN KA RING AYAW MONG IPANGANIB.</strong>",
      "Isang buwan sa calendar ang binalikan mo kahit tapos na kayong mag-compute.",
      "“Ano sa tingin mo?” tanong ng kasama mo.",
      "Gusto mong sabihing handa ka na. Naiintindihan mo kung bakit ninyo binalikan ang option.",
      "Pero may isang buwan sa calendar na paulit-ulit mong tinitingnan.",
      "Nandoon ang renta. May school payment. At may unang property-related amount na gusto mo pang maintindihan bago magbigay ng sagot.",
      "Sa regular na buwan, mukhang manageable ang planong pinag-uusapan ninyo.",
      "Sa buwang iyon, hindi ka pa kampante.",
      "“Ayoko lang na may ma-miss tayo,” sabi mo.",
      "Hindi naman kawalan ng tiwala sa pangarap ninyo ang pag-aalalang iyon.",
      "May mga kasalukuyang responsibilidad ka lang na gusto ring maingatan. 💚",
      "Kapag hindi malinaw kung amount o timing ang nagpapabigat, puwedeng mauwi sa magkaibang usapan ang concern ninyo.",
      "Yung kasama mo, baka iniisip na ayaw mo na sa bahay.",
      "Ikaw naman, baka pinipilit lang ipaliwanag na kailangan mo munang makita ang unang cash requirements.",
      "At kung sasabihin mong okay na habang kulang pa ang basehan, hindi mawawala ang kaba pagkatapos ng usapan.",
      "Mas mahirap magplano kapag may inaasahang figure na sample pa lang o may petsang hindi pa confirmed.",
      "What helps is a review that respects both your interest and your household limits.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IPA-REVIEW ANG COMPUTATION AYON SA MISMONG CONCERN MO.</strong>",
      "Kung initial cash out ang issue, doon tayo magsimula.",
      "Kung recurring payment naman, iba ang details na kailangan nating tingnan.",
      "Let’s use the current Savia computation for your option to review that difficult month: initial amounts, recurring figures, assumptions, at dates na kailangan pang i-confirm.",
      "Hindi kailangang palitan ng “kaya yan” ang tanong na may totoong epekto sa pamilya.",
      "<strong>📝 ANO ANG PUWEDE NATING HIMAYIN SA CONSULTATION?</strong>",
      "💵 Upfront requirements — Ano ang kailangan sa relevant initial steps?",
      "Itanong ang amounts, conditions, at timing. Alamin kung may figure pang estimate o kailangang i-check bago gamitin sa budget ninyo.",
      "🗓️ Monthly overlap — Aling bayad ang tatapat sa regular responsibilities?",
      "Gamitin ang sarili ninyong calendar. Puwede mong ibahagi lang ang range o timing na komportable ka, nang hindi kailangang ikuwento ang buong household finances.",
      "📋 Financing basis — Anong assumptions ang nasa recurring figure?",
      "Kung may term, rate, o approval condition na hindi malinaw, markahan para hindi ito maituring na final nang wala pang basehan.",
      "🤝 A practical conclusion — Ano ang kaya ninyong gawin pagkatapos ng review?",
      "Pagkatapos ng review, ilista kung anong figure ang malinaw na, ano ang pending, at kung may workable na plano para sa buwang iyon. Kayo ang magpapasya kung komportable nang umusad o kailangan pang maghintay.",
      "Mas magaan ka ring makikipag-usap sa kasama mo kapag matutukoy mo ang exact concern.",
      "Hindi na lang “natatakot ako sa budget.” May amount o buwan kayong puwedeng paghandaan at pag-usapan.",
      "<strong>💬 INITIAL CASH OUT BA O REGULAR PAYMENT ANG GUSTO MONG UNAHIN?</strong>",
      "Para sa focused computation review, sabihin ang Savia option, aling bayad o buwan ang concern, at preferred time mo. Puwede mong gamitin ang review para mapag-usapan ninyo ang susunod na hakbang nang may malinaw na figures."
    ]),
    ne_sv_("✍️ Ready mag-reserve? Ano muna ang dapat mong mabasa?", "Reservation process", [
      "<strong>✍️ BAGO ANG BAYAD O PIRMA, NAIINTINDIHAN BA NINYO ANG RESERVATION TERMS?</strong>",
      "Nakauwi ka nang excited mula sa pag-uusap tungkol sa bahay.",
      "“Pwede na raw nating pag-usapan yung reservation.”",
      "Lumapit ang kasama mo at tumabi sa mesa.",
      "“Okay. Ano mismo ang conditions?”",
      "Naalala mo ang amount na nabanggit. Naalala mo ang unit na gusto ninyo.",
      "Pero nang itanong kung ano ang mangyayari kung may magbago sa plano, hindi ka agad nakasagot.",
      "May sinabi kanina, pero hindi mo hawak ang written reference.",
      "Napahinto ang excitement ninyo sa isang practical na kailangan: mabasa nang magkasama ang terms bago umusad. 📋",
      "Para saan ang bayad? Anong option ang sakop? Ano ang kasunod na kailangan ninyong gawin?",
      "At kung may cancellation o refund provision, ano mismo ang nakasaad?",
      "Kapag interest at excitement ang nauuna, madaling isipin na puwedeng basahin na lang ang detalye pagkatapos.",
      "Pero mas mahirap maglinaw ng commitment kapag nakapagbigay na ng bayad o pirma nang hindi pa ninyo naiintindihan ang terms.",
      "Ayaw mo namang ang unang malaking hakbang ninyo ay may kasamang “akala ko.”",
      "Ang gusto mo, pareho kayong alam kung ano ang pinapasukan at bakit kayo komportable rito. 💚",
      "Reading the terms together is part of a confident decision.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING UNAHIN ANG WRITTEN RESERVATION DETAILS PARA SA EXACT OPTION MO.</strong>",
      "Kung interesado ka nang pag-usapan ang reservation, hingin natin ang current applicable terms at i-review ang mga bahaging may tanong ka.",
      "Ask us for the current written reservation terms for the Savia option you want to review. Puwede nating daanan ang unit reference, amount, conditions, at kasunod na actions, kasama ang items na kailangan pang i-confirm.",
      "Hindi kailangang manghula mula sa naaalalang explanation lang.",
      "<strong>📌 ANO ANG DAPAT MALINAW BAGO GUMAWA NG ACTION?</strong>",
      "🏠 The covered option — Anong unit o reference ang tinutukoy ng terms?",
      "Tiyaking tugma sa pinag-aaralan ninyo ang details. Kung may discrepancy sa pangalan, identifier, o amount, ipa-check muna.",
      "💰 Amount and conditions — Ano ang applicable payment at ano ang sakop nito?",
      "Alamin ang written conditions at official payment instructions na relevant sa step. Huwag ipagpalagay na pareho ang terms sa ibang property o dating quote.",
      "📋 Changes or cancellation — Ano ang mismong nakasaad sa provisions?",
      "Kung may refund, cancellation, o other conditions, basahin ang actual wording at itanong ang hindi malinaw bago magbayad o pumirma.",
      "📝 Records and next steps — Ano ang matatanggap at ano ang kasunod?",
      "Ipa-explain ang documentation, required actions, at dates na applicable. Markahan kung may schedule o detail pang hindi confirmed.",
      "Kapag hawak ninyong pareho ang applicable Savia terms, may pagbabasehan na ang usapan tungkol sa commitment.",
      "Puwede ninyong balikan ang isang line sa halip na magtalo kung ano ang narinig kanina.",
      "At kung handa na kayong magpatuloy pagkatapos ng review, mas naiintindihan ninyo ang dahilan.",
      "Kung may concern pa, malinaw kung alin ang dapat sagutin muna.",
      "<strong>💬 MAY RESERVATION TERM KA BANG GUSTONG IPALIWANAG BAGO KA GUMAWA NG HAKBANG?</strong>",
      "Hingin sa reply ang reservation-terms walkthrough para sa Savia option mo. Banggitin ang line na may tanong ka at convenient na oras, para mapag-usapan ito bago ka magbayad o pumirma."
    ]),
    ne_sv_("👀 Pang-ilang zoom na sa photo? Baka kailangan nang makita.", "Encouraging a visit", [
      "<strong>👀 MAY TANONG BANG HINDI NA KAYANG SAGUTIN NG ISA PANG PHOTO?</strong>",
      "Naka-zoom na ang picture sa phone mo.",
      "“Dito ba yung daanan?” tanong ng kasama mo.",
      "Lumipat ka sa next image. Iba ang angle, pero natatakpan naman ng furniture ang gusto ninyong makita.",
      "May video kayong pinanood. Inulit ninyo yung part na dumaan ang camera sa entrance.",
      "Mabilis ang galaw. Hindi pa rin malinaw.",
      "Tumingin ka sa totoong gamit ninyo sa bahay.",
      "“Gusto ko lang makita kung paano tayo gagalaw kapag nandiyan na ito.”",
      "Interesado na kayo sa option. Hindi ninyo hinihingi na sagutin ng photo ang lahat.",
      "Pero habang paulit-ulit ang pagtingin, lumalaki rin ang haka-haka.",
      "Ikaw, iniisip mong kaya naman ang arrangement.",
      "Yung kasama mo, may ibang nai-imagine sa parehong puwesto.",
      "At kung doon lang iikot ang usapan, puwedeng ma-stuck kayo kahit pareho namang gustong umusad. 🤔",
      "Sa puntong ito, baka mas may saysay nang humiling ng viewing ng relevant space kaysa ulitin ang parehong video.",
      "Hindi para piliting magdesisyon sa araw na iyon.",
      "Kundi para magkaroon ng pareho at mas malinaw na basehan.",
      "Lalo na kung ang concern ay galaw, puwesto, o detalyeng hindi maipakita nang sapat ng existing images.",
      "Sometimes, seeing the right part matters more than collecting more photos. 💚",
      "<strong>💡 PUWEDE NATING IPA-CHECK ANG SAVIA PARKWAY SITE VIEWING NA MAY MALINAW NA PAKAY.</strong>",
      "Sabihin natin kung anong option at anong bahagi ang gusto ninyong suriin.",
      "For your Savia visit, ipa-check natin kung makikita ang unit o area na relevant sa concern ninyo. Kasama sa schedule inquiry ang viewing scope, para alam ninyo ang pakay bago bumiyahe.",
      "Mahalagang malaman iyon bago kayo maglaan ng oras at bumiyahe.",
      "<strong>📍 PAANO MAGIGING MAS USEFUL ANG VISIT NINYO?</strong>",
      "🏠 Bring the reference — Itabi ang floor plan o image na may tanong kayo.",
      "Mas madaling ituro ang concern kaysa ilarawan mula sa memory. Kung specific unit ang pinag-aaralan, malinaw dapat iyon sa arrangement.",
      "📏 Bring the relevant measurements — Isang importanteng gamit lang muna kung kailangan.",
      "Kung mesa o cabinet ang concern, isama ang actual size at galaw na kailangan nito. Ipa-check kung anong sukat ang maaari mong makita o ma-verify.",
      "👥 Include the affected person — Sino ang gumagamit ng space na iyon?",
      "Kung puwedeng sumama ang kasama mong may pangunahing concern, mas madali ninyong mapag-usapan ang nakikita. Kung hindi, ihanda ang tanong niya bago pumunta.",
      "📝 Keep a follow-up list — Alin ang nakita at alin ang pending?",
      "Kung may hindi accessible o kailangan ng written confirmation, malinaw dapat iyon pagkatapos ng visit. Seeing a display does not settle every option-specific detail.",
      "Pagkatapos ng visit, itapat ang nakita ninyo sa concern na nakasulat bago kayo pumunta.",
      "Puwedeng may concern na nasagot. Puwedeng may natukoy na kailangan pang ipa-check.",
      "Ang mahalaga, mas malapit kayo sa pag-unawa sa option kaysa sa panghuhula mula sa parehong larawan.",
      "<strong>💬 MAY DALAWANG ARAW KA BANG LIBRE PARA IPA-CHECK ANG VIEWING?</strong>",
      "Magbigay ng dalawang preferred dates at ang detail na pakay ninyo para ma-check ang Savia site viewing. Isama kung sino ang sasama at ang concern niya, para focused ang visit kapag nakumpirma ang arrangement."
    ]),
    ne_sv_("⚖️ Dalawa na lang ang choices. Ano ang tunay na lamang?", "Final comparisons", [
      "<strong>⚖️ SA HULING COMPARISON, PAREHO BA ANG MGA DETALYENG PINAGTATABI NINYO?</strong>",
      "Dalawang property na lang ang nasa notebook.",
      "Nalagyan mo na ng stars ang mga nagustuhan ninyo.",
      "Sa isa, may kitchen detail na paborito ng kasama mo. Sa Savia, may layout arrangement kayong gustong mas suriin.",
      "“Alin ang mas practical?” tanong niya.",
      "Tiningnan mo ang figures.",
      "May current computation ka para sa isa. Sa kabila, headline amount lang ang hawak mo.",
      "May written inclusions sa isang folder. Yung kabilang details, galing pa sa naaalala mong usapan.",
      "Dalawa na lang ang options, pero may mga column pa palang hindi pantay ang laman. 🤔",
      "Kapag mas kumpleto ang information ng isang option, puwede itong magmukhang mas malinaw o mas mahal kahit hindi pa pareho ang categories na nakikita mo.",
      "Baka magkaibang payment phase ang pinagtatabi.",
      "Baka may display item kang isinama sa expectation pero hindi pa verified.",
      "Baka weekend route lang ang na-check sa isa, habang weekday trip ang basehan sa kabila.",
      "At kung doon kayo pipili, may importanteng difference na baka hindi ninyo naintindihan nang maayos.",
      "Hindi naman kailangang patunayan na may isang property na panalo sa lahat.",
      "Ang kailangan ninyo ay malaman kung aling verified differences ang may pinakamalaking epekto sa buhay ninyo. 💚",
      "A fair final comparison makes room for both benefits and real compromises.",
      "<strong>💡 PUWEDE NATING IPA-REVIEW ANG SAVIA PARKWAY DETAILS GAMIT ANG PAREHONG CRITERIA NG KABILANG OPTION.</strong>",
      "Dalhin ang current Savia reference at ang category na gusto ninyong ipagtabi.",
      "For the Savia side, puwede nating balikan ang exact floor plan, current computation, at location reference sa Brgy. Sanja Mayor, Tanza. Kunin naman sa source ng kabilang property ang applicable details nito.",
      "Mas malinaw ang result kapag hindi pinupunan ng hula ang blankong column.",
      "<strong>📋 ANONG MGA DETALYE ANG DAPAT MAGKATAPAT?</strong>",
      "💰 Comparable costs — Pareho ba ang payment stage at time period?",
      "Ihiwalay ang initial amounts, recurring figures, at estimates. Tingnan kung may relevant fees o dates na kailangan pang kumpirmahin sa alinman.",
      "🏠 Written inclusions — Ano ang talagang applicable sa exact options?",
      "Kung may item o finish na mahalaga, hingin ang tamang reference. Hindi sapat ang styled photos para mag-conclude na kasama ito.",
      "📍 Actual routine — Pareho bang schedule ang gamit sa location check?",
      "Isama ang destinations, hatid, at transfers na totoong gagawin ninyo. Mas makabuluhan ito kaysa general statements tungkol sa distance.",
      "🤝 Decision priorities — Alin ang hindi ninyo gustong isakripisyo?",
      "Iugnay ang differences sa napagkasunduan ninyong priorities. May benefit bang madalas ninyong magagamit? May compromise bang iisang tao ang laging sasalo?",
      "Kapag pareho na ang basehan, maipapaliwanag ninyo kung anong difference ang may tunay na halaga sa pamilya.",
      "Hindi dahil mas maraming stars sa page.",
      "Kundi dahil naiintindihan ninyo ang practical effect ng choice sa budget at araw-araw ng pamilya.",
      "At kung may blanko pa, iyon ang malinaw na next question bago ang final decision.",
      "<strong>💬 ANONG CATEGORY ANG HINDI PA PANTAY ANG INFORMATION SA COMPARISON NINYO?</strong>",
      "Dalhin natin sa comparison consultation ang category na kulang pa: costs, inclusions, layout, o route. Sabihin sa reply ang Savia reference at preferred contact time para focused ang follow-up bago kayo pumili."
    ]),
    ne_sv_("📂 Isang araw ang leave mo. Tamang checklist ba ang hawak?", "Document preparation", [
      "<strong>📂 BAGO KA PUMILA PARA SA DOCUMENTS, ALAM BA NATIN KUNG ANO ANG KAILANGAN SA STEP MO?</strong>",
      "Naaprubahan ang isang araw mong leave.",
      "Naisip mong pagkakataon na para asikasuhin ang documents na maaaring kailanganin sa home purchase plan ninyo.",
      "Inilabas mo ang folder. Naglista ng pupuntahan. Nag-message sa kasama mo kung sino muna ang susundo sa bata.",
      "Handa ka nang ayusin ang lakad.",
      "Pero pagbukas mo ng phone, may dalawang checklists.",
      "Yung isa, matagal nang na-forward sa iyo. Yung isa, nakita mo sa ibang conversation tungkol sa financing.",
      "Magkaiba ang ilang items.",
      "“Alin dito ang para sa atin?”",
      "Hindi ka sigurado kung pareho ang financing route, stage, o applicant situation na tinutukoy.",
      "At dahil gusto mong matapos sa isang araw, naisip mong kunin na lang lahat. 📋",
      "Pero may records na nangangailangan ng oras, bayad, o hiwalay na appointment.",
      "May item ding baka hindi pa kailangan sa kasalukuyang step mo.",
      "Kapag maling listahan ang nasunod, puwedeng maubos ang leave mo nang hindi pa rin nakukumpleto ang dapat unahin.",
      "Mas mabigat iyon kung kailangan mo ulit humingi ng oras sa work o makiusap sa pamilya para may sumalo ng ibang responsibilidad.",
      "May halaga ang araw na inilaan mo; gusto mong tama ang maaasikaso mo rito.",
      "Paraan iyon para magamit nang maayos ang kaunting oras na meron ka. 💚",
      "The right checklist can make preparation more focused and less stressful.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IPA-CONFIRM ANG REQUIREMENTS PARA SA MISMONG OPTION AT ROUTE MO.</strong>",
      "Kung interesado ka nang maghanda, sabihin muna ang relevant home reference at financing route na pinag-aaralan mo, kung meron na.",
      "For your Savia option and intended financing route, puwede nating ipa-check ang applicable checklist at kung aling requirements ang kailangan pang kumpirmahin sa relevant provider.",
      "Hindi kailangang magpadala agad ng personal documents para lang magtanong kung tamang checklist ang hawak mo.",
      "<strong>🗂️ ANO ANG MAGANDANG LINAWIN BAGO MAG-ASIKASO?</strong>",
      "📌 Current stage — Ano ang kailangan sa initial step at ano ang kasunod?",
      "Kapag malinaw ang sequence, mas madaling malaman kung ano ang uunahin sa available mong araw at alin ang hindi pa dapat habulin.",
      "📋 Applicable list — Para ba ito sa route at situation mo?",
      "Ipa-check kung may variation sa requirements. Kung may item na conditional, alamin muna kung applicable sa iyo bago kumuha.",
      "🗓️ Timing and format — May requirement ba sa validity o paraan ng submission?",
      "Itanong kung kailangan ng particular format, original, o other conditions, ayon sa official instructions na applicable. Markahan ang hindi pa confirmed.",
      "🤝 Submission contact — Saan at kanino ang tamang follow-up?",
      "Alamin ang official submission arrangements kapag kailangan na. Mas maayos ang paghahanda kapag malinaw kung sino ang sasagot sa requirements questions mo.",
      "Mula sa na-check na listahan, planuhin ang unang lakad at ang records na dapat munang unahin.",
      "Alam mo kung anong office o record ang dapat unahin, ano ang dapat itanong, at saan puwedeng may follow-up.",
      "Mas may direction ang paghahanda kaysa kumuha ng lahat dahil lang may nakita sa forwarded message.",
      "<strong>💬 GUSTO MONG IPA-CHECK MUNA ANG DOCUMENT CHECKLIST MO?</strong>",
      "Bago ang araw ng leave mo, humiling ng checklist review sa reply. Banggitin ang Savia option, financing route kung alam mo na, at kung kailan mo balak mag-asikaso para ma-check ang relevant requirements muna."
    ]),
    ne_sv_("📋 Okay ang reservation. Ano ang una mong gagawin pagkatapos?", "Understanding next steps", [
      "<strong>📋 MAS KAMPANTE KANG UMUSAD KAPAG ALAM MO KUNG ANO ANG KASUNOD.</strong>",
      "“Tapos pagkatapos nito?”",
      "Iyon ang tanong ng kasama mo habang pinag-uusapan ninyo ang possible reservation.",
      "May notes ka naman mula sa naunang explanation.",
      "May petsa. May documents. May record na dapat matanggap.",
      "Pero nang subukan mong ikuwento ang pagkakasunod-sunod, napahinto ka.",
      "“Sandali. Ito ba yung mauuna, o maghihintay muna tayo ng confirmation?”",
      "Nabasa mo ulit ang notes.",
      "Magkakahalo pala ang gagawin ninyo at ang items na kailangan pang i-check.",
      "Hindi pa kayo gumagawa ng next step, pero iniisip mo na kung paano ito isisingit sa work at family schedule.",
      "May araw ka bang dapat ilaan? May bayad bang kailangang i-calendar? Kanino ka magtatanong kung may hindi dumating na reference?",
      "Kapag malabo ang sequence, kahit gusto mong magpatuloy ay may kaba.",
      "Baka may action kang mauna kahit wala pa ang kailangang confirmation.",
      "Baka may petsang akala mo final pero tentative pa lang.",
      "Baka may requirement na hindi naasikaso dahil pareho ninyong inakalang susunod na linggo pa iyon.",
      "Mas madaling maghanda kapag nakikita mo ang kasunod na hakbang, kahit may ibang details pang kailangan ng confirmation.",
      "Gusto mo lang maintindihan ang actual na susunod sa step na pinag-uusapan ninyo. 💚",
      "A clear process helps your family plan responsibilities with fewer assumptions.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IPA-WALK THROUGH ANG APPLICABLE NEXT STEPS BAGO KA MAG-COMMIT.</strong>",
      "Para sa exact option at arrangement na pinag-aaralan mo, hingin natin ang available written process information.",
      "We can walk through the applicable Savia process for that option, using the available written steps to separate your actions, expected records, at dates na hindi pa confirmed.",
      "Hindi tayo mag-a-assume na pareho ang steps at schedule para sa bawat buyer o financing route.",
      "<strong>📝 ANONG MGA BAHAGI ANG DAPAT MAAYOS SA NOTES MO?</strong>",
      "📄 Records — Ano ang dapat mong matanggap sa relevant step?",
      "Ipa-explain kung anong documentation ang applicable at paano mo malalaman kung kumpleto ang record para sa action na ginawa.",
      "🗓️ Dates — Alin ang confirmed at alin ang pending?",
      "I-calendar ang verified dates at lagyan ng malinaw na note ang kailangan pang i-check. Mas madaling iwasan ang magkaibang expectation sa bahay.",
      "📂 Buyer actions — Ano ang nasa inyo at kailan ito kailangan?",
      "Kung may follow-up requirements o payment-related action, linawin ang conditions at applicable instructions bago ninyo planuhin ang lakad.",
      "🤝 Contact and follow-up — Sino ang makakausap kapag may tanong?",
      "Alamin ang relevant contact at kung anong reference ang gagamitin sa inquiry. Mas madaling mag-follow up kapag hindi nagsisimula sa pangkalahatang “ano na po?”",
      "Kapag magkakahiwalay na ang gagawin, hihintayin, at ipa-follow up, mas konkretong mapag-uusapan ang readiness ninyo.",
      "May alam kayong gagawin, may inaasahan kayong update, at may listahan ng hindi pa final.",
      "Hindi kailangang memory test ang process.",
      "Puwede kayong magkaroon ng guide na parehong naiintindihan at mababalikan kapag abala na ulit ang linggo.",
      "<strong>💬 ANONG PART NG AFTER-RESERVATION PROCESS ANG GUSTO MONG MAINTINDIHAN MUNA?</strong>",
      "Mag-request sa reply ng next-steps walkthrough para sa Savia option mo. Sabihin kung records, dates, o buyer actions ang gusto mong unahin at kailan ka convenient, para maiayos ninyo ang plano bago ang commitment."
    ]),
    ne_sv_("💬 Gusto mo na. Ano pa ang gustong malaman ng pamilya?", "Family decision-making", [
      "<strong>💬 HANDA KA NANG MAKINIG SA NEXT STEP. HANDA NA RIN BA ANG MGA KASAMA MONG MAAAPEKTUHAN?</strong>",
      "Excited kang nagkuwento sa hapunan.",
      "“Na-review ko na yung option. May mga bagay na bagay sa atin.”",
      "Ipinakita mo ang floor plan at ang notes mo.",
      "Akala mo, pipili na lang kayo ng oras para sa susunod na usapan.",
      "Pero ang unang tanong ng kasama mo ay tungkol sa school route.",
      "Si Nanay naman, gustong maintindihan ang galaw sa loob kapag may dala siyang gamit.",
      "Yung kapatid na tumutulong mag-budget, unang cash requirements ang hinanap.",
      "Napahinto ka.",
      "“Hindi ba ninyo gusto?”",
      "“Gusto naming maintindihan,” sagot ng isa.",
      "Sa dami ng tanong, hindi mo agad narinig na gusto rin nilang ingatan ang planong mahalaga sa iyo.",
      "Lalo na kapag ikaw ang pinakamaraming nabasang details at sila ngayon pa lang nakakakita ng relevant information.",
      "May mga tanong kang nasagot na para sa sarili mo. May iba silang tanong dahil iba rin ang hahawakan nilang responsibilidad. 💭",
      "Kapag excitement lang ang naipapasa, puwedeng hindi nila makita ang basehan ng confidence mo.",
      "At kapag tanong lang ang naririnig mo, puwedeng maramdaman mong ikaw lang ang gustong umusad.",
      "Sayang kung mauwi sa tampuhan ang usapang pare-pareho ninyong gustong maging maayos para sa pamilya.",
      "Hindi naman kailangang pareho agad ang sagot ninyo.",
      "Mas magandang pareho muna ang pag-unawa sa details na may epekto sa bawat isa. 💚",
      "Their questions can help make the decision more shared and better understood.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IHANDA ANG REFERENCES PARA SA FAMILY CONVERSATION NINYO.</strong>",
      "Sabihin kung ano ang pangunahing concern ng mga kasama mo.",
      "We can bring the relevant Savia floor plan, current computation, or Tanza location details into the discussion. Piliin natin ang reference na direktang makakatulong sa concern ng kasama mo, pati ang kailangan pang i-check.",
      "Kung may kasamang gustong makaintindi mismo, mag-request ng family consultation. Kung actual space ang concern, ipa-check ang guided viewing na maaari niyang salihan.",
      "<strong>🤝 ANO ANG MAKAKATULONG SA MAS MAAYOS NA USAPAN?</strong>",
      "💬 Hear the concern — Itanong kung ano ang gusto nilang malaman at bakit.",
      "Baka ang school route ay usapin ng hatid. Baka ang budget question ay tungkol sa buwang maraming bayarin. Mas specific ang follow-up kapag narinig ang dahilan.",
      "📄 Share the right reference — Ipakita ang detail na applicable sa option.",
      "Mas madaling maintindihan ang sagot kapag pareho ang floor plan o dated computation na binabasa, kaysa maghalo ang magkakaibang screenshot.",
      "📝 Keep open questions visible — Huwag punan ng hula ang hindi pa alam.",
      "Kung may kailangan pang i-confirm, isulat. Puwedeng iyon ang pakay ng susunod na consultation sa halip na mag-review ulit ng buong overview.",
      "👥 Agree on the next conversation — Ano ang makakatulong para makasagot ang lahat?",
      "Baka maikling review nang magkakasama. Baka site visit para sa specific concern. Pakinggan kung aling step ang may saysay sa mga kasali.",
      "Mas may confidence kang magpatuloy kapag alam mong narinig ang mga kasama mo.",
      "Hindi dahil natahimik na sila sa pagtatanong.",
      "Kundi dahil may malinaw na sagot o follow-up ang mga bagay na mahalaga sa kanila.",
      "<strong>💬 ANO ANG ISANG TANONG NG PAMILYA NA GUSTO MONG MAIHANDA ANG SAGOT?</strong>",
      "Isama ang tanong ng pamilya sa reply at piliin kung joint consultation o guided viewing ang mas makakatulong. Magbigay ng preferred time o araw para ma-check ang arrangement na puwede ninyong salihan nang magkasama."
    ]),
    ne_sv_("🔎 Kasama ba talaga? Yung maliit na tanong na may epekto.", "Final clarification", [
      "<strong>🔎 MAY ISANG DETALYE KA BANG AYAW NANG IPAGPALAGAY LANG?</strong>",
      "“Kasama na ba yun?”",
      "Tumingin ka ulit sa photo ng unit na nagustuhan ninyo.",
      "May detail sa finish o cabinet na napansin ng kasama mo. Maliit lang sa larawan, pero may gamit siyang naiisip para rito.",
      "“Parang nabanggit,” sagot mo.",
      "Binuksan mo ang isa pang photo. Magkaiba ang angle at hindi ka na sigurado kung pareho ang reference.",
      "Biglang naging mahalaga ang simpleng tanong.",
      "Kasi kung display lang pala iyon o hindi applicable sa exact option ninyo, may epekto sa sariling budget at arrangement.",
      "Hindi naman kailangan nitong baguhin ang buong preference mo.",
      "Pero ayaw mong magplano na parang confirmed na, tapos saka lang malaman ang pagkakaiba.",
      "Kapag nasa dulo ka na ng evaluation, may mga detalyeng madaling ipagpaliban.",
      "“Maliit na bagay lang.”",
      "“Siguro pareho naman.”",
      "Pero yung maliliit na assumptions, puwedeng maging dahilan ng hindi pagkakaintindihan pagkatapos.",
      "Ikaw, may inaasahang kasama.",
      "Yung pamilya mo, may inaasahang puwede nang gamitin.",
      "At kung memory lang ang hawak ninyo, mahirap sabihin kung alin ang dapat pagbasehan. 🤔",
      "Yung sagot sa “kasama ba?” ay bahagi ng budget at expectation ng pamilya, kaya may dahilan kang humingi ng malinaw na reference.",
      "It's a practical way to protect the plan your family is making. 💚",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING ITURO ANG EXACT DETAIL AT IPA-CHECK ANG APPLICABLE REFERENCE.</strong>",
      "Kung inclusion ang tanong, dalhin ang photo o line na pinagmulan nito at ang unit reference na pinag-aaralan mo.",
      "Kung payment, status, o ibang detail naman, puwede rin nating tukuyin ang mismong item na gusto mong malinawan.",
      "Let’s match the detail to the applicable Savia unit reference and written information. Kung galing sa dressed-up unit photo ang expectation, itanong natin kung ano talaga ang inclusion para sa option mo.",
      "<strong>📌 ANO ANG MAKAKATULONG SA ISANG MALINAW NA FINAL CHECK?</strong>",
      "🏠 Exact option — Aling unit o home reference ang concern?",
      "Mahalagang hindi mapaghalo ang general model information, display details, at terms para sa specific option mo.",
      "📱 Source detail — Saan mo nakita o nabasa ang item?",
      "Ituro ang photo, quote line, o dated message para malinaw kung anong tanong ang sinasagot. Mas useful ito kaysa “yung nakita natin dati.”",
      "📋 Applicable confirmation — Anong reference ang available para rito?",
      "Kung inclusions, hingin ang relevant written details. Kung may discrepancy, ipa-explain bago gumamit ng assumption sa budget o setup ninyo.",
      "📝 Clear status — Nasagot na ba o may follow-up pa?",
      "Kung wala pang confirmation, dapat malinaw iyon sa notes ninyo. Hindi kailangang tratuhin ang pending detail na parang settled na dahil malapit na kayong magdesisyon.",
      "Kapag may tamang sagot, mas maayos mong maipapaliwanag sa bahay ang implication nito.",
      "Baka wala nang kailangang baguhin. Baka may item kayong dapat isama sa sariling plano.",
      "Ang mahalaga, pareho na ang naiintindihan ninyo.",
      "Kung may pending confirmation, iyon ang malinaw na agenda ng follow-up. Kapag may sagot na, maaari na ninyong pag-usapan kung handa sa kasunod na hakbang.",
      "<strong>💬 ANONG SAVIA DETAIL ANG GUSTO MONG MAY MALINAW NA CONFIRMATION?</strong>",
      "Ipa-check sa reply ang exact item, source reference, at Savia option. Kung kailangan ng maikling clarification call, banggitin ang convenient time mo para malinawan ang detail bago ka magplano ng susunod na action."
    ]),
    ne_sv_("☎️ Kung mag-uusap tayo, ano ang gusto mong malinaw pagkatapos?", "Personalized consultation", [
      "<strong>☎️ HINDI MO KAILANGANG ULITIN ANG BUONG SEARCH. PUWEDE TAYONG MAGSIMULA SA KAILANGAN MO NGAYON.</strong>",
      "May maliit kang bakanteng oras bago sumunod na work call.",
      "Naisip mong magtanong tungkol sa home option na pinag-aaralan ninyo.",
      "Pero pagtingin mo sa notes, ang dami nang impormasyon.",
      "May floor plan. May location details. May computation na gusto mong balikan.",
      "“Ano ba ang dapat unahin?”",
      "Ayaw mong maubos ang maikling oras sa overview na nabasa mo na.",
      "Gusto mong may isang sagot na maidadala sa usapan ninyo mamayang gabi.",
      "Yung kasama mo, gustong malaman kung kailan maaaring mag-viewing.",
      "Ikaw naman, may tanong sa figures bago ka maging komportableng magplano ng visit.",
      "Kaya ang ending, wala ka munang naipadalang message.",
      "Gusto mong makipag-usap. Ang hinihintay mo lang ay malinaw na pakay para sulit ang oras na mailalaan mo.",
      "Baka hindi mo lang alam kung paano ito magiging useful sa stage na naroon ka.",
      "At kapag mukhang kailangan mong ikuwento ang lahat mula umpisa, madaling isipin na sa mas maluwag na araw na lang.",
      "Pero habang walang focused follow-up, pareho pa rin ang umiikot na tanong sa bahay.",
      "Numbers muna? Viewing muna? May detail bang kailangang kumpirmahin bago ang alinman?",
      "You don't need a perfect agenda to ask for a useful conversation. 💚",
      "Kahit isang sentence tungkol sa nagpapahirap sa next step, puwedeng magandang simula.",
      "<strong>💡 SA SAVIA PARKWAY, PUWEDE NATING IAYON ANG CONSULTATION SA MISMONG PAKAY MO.</strong>",
      "Sabihin ang option na pinag-aaralan ninyo at ang sagot na pinakamakakatulong ngayon.",
      "Choose what would help you move forward with Savia: a review of the current computation, a viewing request tied to a floor plan concern, or clarification of the exact option’s details.",
      "Kung may kailangan pang i-check, puwedeng malinaw na follow-up ang kalabasan ng usapan.",
      "<strong>🤝 ANONG URI NG CONSULTATION ANG MAKAKATULONG SA IYO?</strong>",
      "💰 Numbers review — Kung budget detail ang nagpapahinto.",
      "Ituro ang figure o payment date na gusto mong maintindihan. Mas madaling mag-focus kapag may current reference para sa exact option at malinaw kung ano ang pending confirmation.",
      "👀 Viewing discussion — Kung may concern na mas madaling makita.",
      "Sabihin ang room, route, o arrangement na pakay ninyo. Puwedeng i-check ang possible schedule at viewing scope bago kayo gumawa ng travel plan.",
      "🏠 Option clarification — Kung may tanong sa status o applicable details.",
      "Ibigay ang reference para maiwasan ang halo-halong screenshots. Kung kailangang i-verify ang information, dapat malinaw kung ano ang follow-up.",
      "👥 Shared conversation — Kung mas makakatulong na may kasama kang decision-maker.",
      "Puwedeng sabihin ang main concern ng pamilya at kung email o maikling tawag ang practical. Timing can be coordinated based on the arrangements that can be confirmed.",
      "Bago matapos ang consultation, tukuyin natin ang nasagot, anumang pending check, at ang practical na susunod mong hakbang.",
      "May maibabalik kang bago sa pamilya, at may dahilan kung bakit iyon ang susunod ninyong pag-uusapan.",
      "Hindi kailangang tapusin ang desisyon sa mismong conversation.",
      "Mas mahalagang magamit mo ang oras para maintindihan ang bagay na may epekto sa next step ninyo.",
      "<strong>💬 ANO ANG GUSTO MONG MALINAW PAGKATAPOS NG ISANG MAIKLING USAPAN?</strong>",
      "Piliin sa reply: computation review, viewing discussion, o option clarification. Isama ang Savia reference, preferred contact time, at kung email o tawag ang convenient para mai-coordinate ang consultation na may malinaw na pakay."
    ])
  ]
};

function ne_getSaviaTemplate_(stage, index, clientName) {
  stage = String(stage || '').toLowerCase();
  var list = NE_SAVIA_LIBRARY[stage];
  if (!list) throw new Error('Unknown Savia nurture stage: ' + stage);
  index = Number(index);
  if (!Number.isInteger(index) || index < 0 || index >= list.length) {
    throw new Error('Savia template index must be between 0 and 9.');
  }
  var t = list[index];
  return {
    stage: stage,
    templateNumber: index + 1,
    angle: t.angle,
    subject: t.subject,
    greeting: 'Hi ' + (String(clientName || '').trim() || 'there') + '!',
    body: t.body,
    isSavia: true
  };
}

// Savia layout, used by the welcome AND the nurture emails.
function ne_buildSaviaHtml_(template) {
  var G = '#2F5A35';
  var P = 'margin:0 0 14px;font-size:15px;line-height:1.7;color:' + G + ';';
  var body = String(template.body || '').replace(/<p>/g, '<p style="' + P + '">');
  var fb = NE_SAVIA_FB_URL
    ? '<tr><td align="center" style="padding:6px 30px 18px;"><a href="' + ne_escapeHtml_(NE_SAVIA_FB_URL) +
      '" style="display:inline-block;background:#1877F2;color:#FFFFFF;font-size:12px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:4px;">&#128077; Join us on Facebook</a></td></tr>'
    : '';

  var html = ''
    + '<!DOCTYPE html><html lang="en"><head>'
    + '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1.0">'
    + '<title>' + ne_escapeHtml_(template.subject) + '</title></head>'
    + '<body style="margin:0;padding:30px 10px;background:#F4F6F3;font-family:Arial,Helvetica,sans-serif;color:' + G + ';">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center">'
    + '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#FFFFFF;border:1px solid #D5E0D3;">'

    // Green header
    + '<tr><td align="center" bgcolor="#2D5733" style="background:#2D5733;padding:34px 24px 22px;">'
    + '<img src="' + NE_SAVIA_LOGO_URL + '" alt="Savia Parkway" style="display:block;width:auto;height:110px;max-width:100%;margin:0 auto 14px;border:0;">'
    + '<div style="font-size:10px;letter-spacing:1.5px;font-weight:700;color:#9DB89A;">BY 650 HOMES &nbsp;&middot;&nbsp; TANZA, CAVITE</div>'
    + '</td></tr>'

    // Greeting + body
    + '<tr><td style="padding:30px 32px 8px;">'
    + '<p style="margin:0 0 22px;font-size:17px;font-weight:700;color:#1F3F24;">' + ne_escapeHtml_(template.greeting) + '</p>'
    + body
    + '</td></tr>'

    // Signature
    + '<tr><td style="padding:0 32px 14px;"><div style="border-top:1px solid #D5E0D3;padding-top:20px;line-height:1.6;color:' + G + ';">'
    + '<strong style="display:block;font-size:19px;letter-spacing:0.5px;color:#1F3F24;margin-bottom:4px;">Team Savia Parkway</strong>'
    + '<span style="font-size:13px;">&#128205; Brgy. Sanja Mayor, Tanza, Cavite</span></div></td></tr>'
    + fb

    // Team photo
    + '<tr><td style="padding:0;"><img src="' + NE_SAVIA_FOOTER_URL + '" alt="Savia Parkway team" style="display:block;width:100%;height:auto;border:0;"></td></tr>'

    // Disclaimer
    + '<tr><td align="center" style="background:#F4F6F3;border-top:1px solid #D5E0D3;padding:14px 20px;font-size:10px;line-height:1.6;color:#8A9F87;">'
    + 'Natanggap mo ang email na ito dahil nagpadala ka ng inquiry sa Savia Parkway website.<br>'
    + 'Kung hindi ikaw ang nagpadala nito, maaari mong balewalain ang mensaheng ito.</td></tr>'

    + '</table></td></tr></table></body></html>';
  return ne_encodeNonAsciiHtml_(html);
}

// ---------- Safe test senders (only to NE_TEST_EMAIL) ----------
function ne_sendSaviaTest_(template, label) {
  if (NE_TEST_MODE !== true) throw new Error('Test mode is disabled. No email was sent.');
  ne_sendUtf8Email_(NE_TEST_EMAIL, '[TEST - ' + label + '] ' + template.subject,
    ne_htmlToText_(template.greeting + '\n\n' + template.body + '\n\nTeam Savia Parkway'),
    { name: 'Savia Parkway', htmlBody: ne_buildSaviaHtml_(template) });
  return 'Test sent to ' + NE_TEST_EMAIL + ': ' + label;
}
function ne_testSaviaWelcome() { return ne_sendSaviaTest_(ne_saviaWelcomeTemplate_('Test Client'), 'SAVIA WELCOME'); }
function ne_testSaviaCold1()   { return ne_sendSaviaTest_(ne_getSaviaTemplate_('cold', 0, 'Test Client'), 'SAVIA COLD 1'); }
function ne_testSaviaWarm1()   { return ne_sendSaviaTest_(ne_getSaviaTemplate_('warm', 0, 'Test Client'), 'SAVIA WARM 1'); }
function ne_testSaviaHot1()    { return ne_sendSaviaTest_(ne_getSaviaTemplate_('hot', 0, 'Test Client'), 'SAVIA HOT 1'); }

/** Alara Village welcome and buyer nurture campaign. */
var NE_ALARA_SITE_URL = 'https://alaravillage.homes/';
var NE_ALARA_LOGO_URL = 'https://i.imgur.com/Zf92NYG.png';
var NE_ALARA_SUBJECT = "🌿 Mahal mo ang bahay ninyo. May routine bang nahihirapan nang magkasya?";
var NE_ALARA_TEAM = 'Team Alara Village';

function ne_isAlaraLead_(source) {
  var value = String(source || '').trim().toLowerCase();
  return value === 'alara' || value === 'alara village' || value === 'alara_village' ||
    /^https?:\/\/(?:www\.)?alaravillage\.homes(?:[/?#]|$)/.test(value);
}

// Each row contains an emoji subject, buyer concern, project context, and reply prompt.
var NE_ALARA_LIBRARY = {
  cold: [
    ["📚 Bakit nasa tabi ng pinggan ang science project?", "🍽️ MAY ORAS PARA SA HAPUNAN. MAY PUWESTO PA BA PARA SA TINATAPOS NIYA?", "“Ma, huwag muna diyan. Hindi pa tuyo.”\nIlalapag mo sana ang mangkok nang mapansin mo ang maliit na model ng bulkan sa dulo ng mesa.\nMay karton, pandikit, at mga papel na may pangalan ng bata. Bukas na ang pasahan. Kanina pa niya inaayos kung paano hindi tatagilid ang ginawa niya.\n“Saan natin ilalagay habang kumakain?” tanong mo.\nTumingin siya sa ibabaw ng cabinet. Masyadong mataas. Sa sahig naman, baka matapakan ng bunso.\nKaya inilapit ninyo ang mga plato sa kabilang dulo. May kumain nang nakatagilid. May basong kailangang bantayan tuwing may aabot sa ulam.\nNatuloy ang hapunan. Pero buong kain, nakatingin pa rin ang bata sa project niya. 📚\nHindi naman laging kulang ang mesa. Sa almusal, okay ang lahat. Ang hirap lumalabas kapag may gawaing kailangang manatili habang may iba nang magsisimula.\nIsang project ngayong gabi. Bukas, baka reviewer na kailangang nakabukas o art materials na hindi pa puwedeng ligpitin.\nKapag paulit-ulit, ikaw ang laging naghahanap ng paglilipatan. Yung bata naman, natututong huminto kahit nasa gitna pa siya ng ginagawa.\nNakakapagod ding marinig sa sarili mo ang “mamaya na” kahit gusto mo siyang suportahan. Gusto mong maayos ang kainan at may pagkakataon siyang tapusin ang pinaghirapan niya.\nHindi kailangang magsimula sa tanong kung ilang kuwarto ang gusto ninyo.\nBaka mas useful munang itanong: anong gawain ang kailangan ng puwestong hindi agad mawawala kapag oras na ng ibang routine? 💚\n💡 SIMULAN SA GAWAING KAILANGANG MANATILI.\nKapag malinaw iyon, may mas konkretong paraan para tumingin ng bahay. You can review the space around a real activity, including the things that need to stay out overnight.\nKung kasama sa pinag-aaralan mo ang Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, puwede nating gamitin ang available model information bilang panimulang reference.\nSa plans ng Veta, Zila, Raya, o Yana, maaari nating hanapin ang arrangement na gusto ninyong suriin. Hindi natin kailangang ipagpalagay na may nakahandang study corner ang bawat model.\n📐 Lugar para sa schoolwork — Ilagay sa plano ang maliit na desk o surface na iniisip ninyo, kasama ang chair at storage. Mas makikita kung may arrangement na puwedeng pag-iwanan ng ginagawa niya habang naghahanda kayo ng pagkain.\n🍲 Sabayang paggamit — Sundan ang oras ng paghahanda at pagkain. May makakadaan ba habang nakaupo ang bata, at saan ilalapag ang mga kailangang hindi magalaw?\n🧒 Tulong at pagbabantay — Isipin kung sino ang lalapitan niya kapag may tanong. May arrangement bang gusto ninyong subukan para makapag-aral siya habang may adult na gumagawa rin?\n🔎 Kulang na detalye — Markahan ang dimensions at model details na hindi malinaw sa available plan. Puwede nating ipa-confirm ang mga iyon bago sabihing kasya ang setup.\nYou can start with one unfinished activity. Hindi kailangang planado na ang bawat room bago maintindihan kung saan kayo laging nag-aagawan ng puwesto.\nPuwedeng ibang ayos lang ng gamit ang unang matuklasan ninyo. Puwede ring may requirement na ngayon lang ninyo napangalanan.\nYung maliit na bulkan sa mesa, may sinasabi pala tungkol sa kailangan ninyo sa bahay: may gustong matapos ang bata habang tuloy rin ang buhay ng pamilya.", "Anong ginagawa ng anak mo ang madalas kailangang itabi kapag kakain na kayo?"],
    ["🚏 “Malapit naman.” Pero paano kapag may kailangang sumundo?", "📍 KAPAG MAY BIGLANG OVERTIME, PAANO ANG TAONG SASALO SA SUNDO?", "Nasa group chat ang usapan tungkol sa bahay na nakita mo.\n“Okay yung lugar,” sabi ng kapatid mo. “Madali naman tayong makakapunta.”\nNatuwa ka. Siya ang madalas tumulong kapag kailangan ng susundo sa anak mo.\nPero nang itanong mo kung paano siya manggagaling sa trabaho, napahinto siya.\n“Ay, iba pala yung daan ko kapag hapon.”\nIkaw, umagang biyahe ang nasa isip. Siya, galing sa ibang lugar pagkatapos ng shift. Yung anak mo naman, may oras ng uwian na hindi puwedeng basta ilipat.\nMaganda ang pagkakalarawan ninyo sa location. Magkaiba pala ang biyaheng ginagamit ninyong basehan. 🤔\nSa kasalukuyang setup, kabisado na ninyo kung sino ang tatawagan kapag may biglang overtime. May suki kang sakayan. Alam ng kapatid mo kung saan kayo magkikita.\nHindi perfect, pero may sistemang gumagana dahil natutunan ninyo sa paulit-ulit na araw.\nKapag bagong location ang tinitingnan, madaling mapansin ang malalapit na establishments at makaligtaan ang mga taong nagpapatakbo ng routine ninyo.\nSino ang may unang hatid? Sino ang may huling sundo? Paano kapag hindi makakasama ang taong karaniwang may sasakyan?\nMinsan, doon nanggagaling ang pag-aalangan mo kahit gusto mo ang bahay. Hindi mo pa makita kung paano magtutulungan ang pamilya kapag ibang lugar na ang pinanggagalingan.\nMay halaga ang concern na iyon. A location decision affects the whole arrangement, including the person who steps in when your schedule changes.\n🚏 ISAMA SA MAPA ANG TAONG TINATAWAGAN MO KAPAG MAY BIGLANG ABALA.\nKahit simpleng notes lang: pangalan, pinanggagalingan, destination, at oras. Isama ang ordinaryong araw at isang sitwasyong may kailangang sumalo.\nKung tinitingnan ninyo ang Alara Village, gamitin ang location nito sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite bilang reference para sa route review.\nPuwede nating tingnan ang available project location information at ilista ang access questions na dapat pang sagutin. Hindi iyon pangako ng partikular na travel time o available na sakay.\n“Paano kung ako ang may sundo?”\nSundan ang regular mong commute, kasama ang transfers, hintayan, at lakad. Idagdag ang school trip hanggang balik para makita kung saan nagkakasabay ang responsibilidad at oras. Kung iba ang route sa uwi, isama rin iyon sa notes.\n“Paano kung si Kapatid muna?”\nGamitin ang pinanggagalingan niya at oras ng uwian niya. Doon makikita kung anong access information ang kailangan bago kayo umasa na makakasalo siya kapag may overtime ka.\nI-check ang transport options at kondisyon ng daan sa relevant na oras. Lagyan ng petsa at context ang observations para hindi maging permanenteng assumption ang isang magaan na biyahe.\nThat way, kasama sa location check ang tulungang gusto ninyong mapanatili. Mas madaling pag-usapan kung sino ang may kayang sumalo at kung aling bahagi ang kailangan pa ng ibang arrangement.\nKapag may kulang na access detail, iyon muna ang puwedeng itanong sa Alara team. Hindi kailangan agad magtakda ng viewing para mapangalanan ang concern.\nSa family chat, may mas malinaw ka nang maipapakita kaysa “okay naman ang lugar.”\nMay ruta na kayong titingnan nang magkakasama, pati ang biyaheng gagawin ng taong laging handang tumulong.", "Sino ang karaniwang sumasalo sa hatid o sundo kapag nagbabago ang schedule mo?"],
    ["🎧 Bakit may “may meeting ako” na note sa pinto?", "💻 GUSTO MONG MAKAPAGTRABAHO NANG HINDI KAILANGANG MANAHIMIK ANG BUONG BAHAY.", "May handwritten note sa pinto: “Meeting, 2–3 PM.”\nBago ka pumasok, sinabi mo sa pamilya na may presentation ka. Naiintindihan naman nila.\nPero alas-dos din ang dating ng delivery. Yung headset mo, naiwan sa kabilang room. At may kasamang galing night shift na sinusubukang matulog.\nNaging tahimik ang lahat, pero kita mong nag-aabang sila kung kailan ka matatapos.\nPagkatapos ng call, saka nagtanong ang bata kung puwede na siyang pumasok para kunin ang gamit niya.\n“Kanina pa ba?” tanong mo.\nTumango siya. Ayaw ka raw niyang maistorbo.\nNagawa mo ang presentation. Pero parang buong bahay ang nag-adjust para lang maitawid ang isang oras. 🎧\nHindi naman masamang humingi ng katahimikan. Ang mahirap, kapag laging may ibang routine na kailangang huminto para makapagtrabaho ka.\nMay tulog na kailangang protektahan. May batang may sariling ginagawa. May taong hindi alam kung kailan puwedeng dumaan.\nMinsan, pati ikaw nahihiyang ulitin ang paalala. Alam mong bahay din nila iyon.\nKaya kapag nakakita ka ng listing na may dagdag na room, mabilis mong naiisip: “Diyan na ako magwo-work.”\nPero bago masabing solved na, may mga tanong pa. Saan ilalagay ang desk? May ibang gagamit ba ng room? Dadaan ba roon ang mga kailangang kunin habang may call?\nPrivacy is partly about the arrangement and timing of activities. Hindi sapat na may bakanteng sulok sa isang larawan.\n💡 ISANG WORK HOUR MUNA ANG ILAPAT SA PLANO.\nPiliin yung oras na maraming kailangang magsabay. Isama kung sino ang nasa bahay, ano ang ginagamit nila, at anong gamit ang dapat malapit sa iyo.\nKung pinag-aaralan mo ang Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, puwede nating gamitin ang available floor plans para pag-usapan ang posibleng work arrangement.\nYou can use that hour to see where your work needs overlap with everyone else’s. Mas malinaw kung anong arrangement ang gusto mong suriin bago ka ma-attach sa isang room sa picture.\n🪑 Work essentials — Ilagay ang desk, chair, at gamit na kailangan sa call. Isama ang puwang kapag tatayo ka at ang storage na bubuksan habang nagtatrabaho.\n🚪 Shared access — Sundan kung may kailangang dumaan o kumuha ng gamit sa lugar na iniisip mo. Puwedeng pag-aralan ang ibang placement bago tawaging dedicated work area ang room.\n🛏️ Kasabay na pahinga — Isama ang taong natutulog o nag-aaral sa oras ng trabaho mo. May routine din siyang gustong magawa nang hindi kailangang maghintay na matapos ang call mo.\n🔎 Details to verify — Ipa-confirm ang dimensions at applicable model details na kulang. Ang actual noise, internet options, at ibang work requirements ay may sarili ring checks; hindi sila napapatunayan ng floor plan lang.\nKapag malinaw ang mga galaw na kailangang magsabay, mas specific na ang setup na hinahanap mo. May mapag-uusapan kayo tungkol sa puwesto ng trabaho, access sa gamit, at pahinga ng ibang kasama.\nThe aim is an arrangement you can assess together, with a clear view of who would need to adjust. Actual sound conditions still need their own check.\nBaka may arrangement na worth it pang tingnan. Baka may concern na dapat munang maipaliwanag bago kayo pumili.\nAng mahalaga, kasama na sa pagtingin mo sa bahay ang trabaho mo at ang buhay ng mga taong kasama mo.", "Anong oras ng workday mo ang pinakamahirap isabay sa routine ng pamilya?"],
    ["🌿 “Bukas na lang, Tay.” Ilang beses nang naudlot ang lakad?", "🌳 MAY HALAGA RIN ANG LAKAD NA WALANG KAILANGANG BILHIN O PUNTAHANG MALAYO.", "Kakatapos lang magtupi ng damit ni Tatay nang tumingin siya sa labas.\n“Samahan mo akong maglakad?”\nGusto mo rin. Maghapon kang nakaupo, at may ilang minuto pa bago magsimula ang paghahanda ng hapunan.\nPero nang pag-usapan ninyo ang pupuntahan, may kailangan palang sakyan. Kung sa mall, magbibihis pa. Kung sa paborito ninyong lugar, baka abutin na kayo ng gabi.\n“Bukas na lang, Tay.”\nTumango siya at naupo ulit. Binuksan mo ang phone. Maya-maya, dumating na ang oras ng pagluluto.\nWalang malaking abalang nangyari. May simpleng pagkakataon lang na hindi natuloy. 🌿\nKapag iniisip ang family time, madalas outing o buong libreng hapon ang pumapasok sa isip.\nPero may mga kuwentong lumalabas habang naglalakad. Yung tungkol sa kapitbahay noon. Yung bagay na hindi mo naitanong habang pareho kayong may ginagawa.\nHindi naman kailangang may espesyal na lakad para doon. Kailangan lang ng pagkakataong lumabas nang practical sa oras at lakas na meron kayo.\nKaya kung tumitingin ka ng community na may park sa plano, natural lang matuwa. Naiisip mo agad ang ganitong sandali kasama ang pamilya.\nMay magandang tanong kasunod ng excitement: paano talaga ito papasok sa ordinaryong araw ninyo?\nKung mahirap ang daan para sa kasama mo, o hindi pa malinaw ang status ng space, kailangan mong malaman iyon bago isama sa inaasahang routine.\n💡 GAMITIN ANG MAIKLING LAKAD BILANG BASEHAN.\nIsipin kung sino ang sasama, anong oras kayo libre, at gaano kasimpleng activity ang gusto ninyo. You do not need a full weekend itinerary to identify what matters.\nSa available Alara Village project information, may planned Forest Park at Midparks. Puwede nating tingnan ang mga ito sa site plan at ilista ang questions na relevant sa lakad ninyo.\nAng Alara ay nasa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite. Ang pagbanggit sa parks ay tungkol sa planned community features; kailangan pang i-check ang current project status at applicable access.\n🚶 Isipin muna ang paglabas ninyo ng pinto.\nSa site plan, tingnan kung nasaan ang planned park kaugnay ng home option. Hingin ang mas malinaw na reference kung hindi sapat ang illustration para maintindihan ang daan na iniisip ninyo.\nKasama si Tatay sa lakad, kaya mahalaga ang pace niya, kailangan niyang pahinga, at anumang mobility concern. Ang actual surface, route, at access details ay kailangan pang kumpirmahin bago masabing komportable para sa kanya.\nSaka isipin ang oras ng pagbalik. Kung saglit lang ang pagitan ng trabaho at hapunan, iyon ang gamitin sa pagtingin sa possible routine. Mas makikita kung may praktikal na silbi sa ordinaryong araw ang planned space.\nItanong din kung ano ang may current confirmation at anong bahagi ang maaaring makita kung may visit na maiaayos. Huwag munang ituring na operational ang nasa site plan.\nA short walk can mean time to hear a story you would otherwise miss habang pareho kayong may ginagawa. Kaya may saysay na alamin ang daan at status bago umasa sa ganitong routine.\nMay puwang pa ring matuwa sa idea habang maingat sa details. Mas malinaw mo lang maipapaliwanag sa pamilya kung ano ang inaasahan at ano ang hinihintay pang update.\nSa susunod na magsabi si Tatay ng “isang ikot lang,” may partikular ka nang routine na kasama sa paghahanap ng bahay.", "Sino ang gusto mong makasama sa isang maikling lakad pagkatapos ng maghapong gawain?"],
    ["💸 May ipon ka na. Bakit ayaw mo pang galawin?", "💸 GUSTO MONG MAGKABAHAY. PAANO ANG MGA GASTUSING HINDI NAMAN HIHINTO?", "Quick question lang… kapag may ipon ka na para sa bahay, madali na bang sabihing ready ka?\nBinuksan mo ang savings notes ninyo isang gabi. Matagal ninyong binuo ang halagang iyon.\nMay mga lakad na pinalampas. May bonus na hindi ginalaw. May buwan na mas maliit ang naidagdag, pero tinuloy ninyo pa rin.\n“Pwede na sigurong magtanong,” sabi ng kasama mo.\nGusto mong sumang-ayon. Pero nang tingnan mo ang account, naisip mo ang enrollment at ang regular na ipinapadala kay Nanay.\nMay hiwalay kayong nakalaan, pero hindi pa malinaw kung anong bahagi ang kakailanganin agad para sa bahay.\n“Paano kung may sumunod pang bayad bago tayo makabuo ulit?”\nHindi mo pa alam ang sagot. Kaya isinara mo muna ang notes. 💸\nMahirap galawin ang ipong pinaghirapan kapag hindi mo makita ang kasunod na buwan.\nHindi sapat para sa iyo ang marinig na may maliit na starting amount. Gusto mong malaman kung para saan iyon, anong kasunod, at kailan dapat handa ang bawat halaga.\nKapag kulang ang picture, puwedeng magmukhang delikado ang lahat. O kabaligtaran: puwedeng masabi mong kaya dahil unang figure lang ang napaghandaan.\nParehong mahirap kapag saka pa lang lilinaw ang details matapos kayong gumawa ng plano.\nYou want room for the home goal and for the responsibilities your household already carries.\nMay saysay ang pag-iingat mo. Puwedeng ang unang hakbang ay humingi ng mas malinaw na reference bago magdesisyon kung anong budget ang komportable ninyong ilaan.\n💡 HIWALAYIN ANG UNANG HALAGA, MGA KASUNOD NA BAYAD, AT SARILI NINYONG GASTOS.\nKung pinag-aaralan mo ang Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, puwede nating hingin ang current computation para sa model o option na gusto mong maintindihan.\nWith the applicable written details, mas makikita kung anong bahagi ng ipon ang tinatanong mo at anong kasunod na payments ang kailangang maintindihan. Hindi natin gagamiting final commitment ang isang sample figure sa post.\n🧾 Unang amounts — Tukuyin kung para saan ang bawat bayad at saang step ito applicable. Itanong kung may iba pang charges o conditions na dapat kasama sa unang review.\n📆 Sequence at dates — Ilagay ang relevant payments sa tabi ng payday, school expenses, at regular bills. Mas makikita kung aling linggo ang kailangan ng mas maingat na paghahanda.\n🏠 Household preparations — Ihiwalay ang sarili ninyong estimate para sa furniture, paglipat, o ibang personal na plano. Hindi dapat mapagkamalang kasama sa property computation ang mga iyon.\n🔎 Estimates at assumptions — Markahan ang sample, financing-dependent, o kailangan pang i-confirm. Ang actual terms at anumang required approval ay kailangang malinaw bago gamiting basehan ng pangmatagalang budget.\nKapag magkahiwalay ang property payments at sarili ninyong expenses, mas madali ninyong makikita kung anong kailangang ihanda habang tuloy ang enrollment, bills, at tulong kay Nanay. You can talk about the difficult month directly, using the same reference.\nPuwedeng makita na may bahagi kayong kailangang pag-ipunan pa. Puwede ring timing ang concern at may tanong na kailangan munang sagutin tungkol sa payment phase.\nHindi kailangang magbayad para lang mapangalanan ang tanong na iyon.\nKapag binuksan mo ulit ang savings notes, may mas malinaw ka nang hinahanap: kung paano ihahanda ang bahay habang may puwang pa rin para sa mga responsibilidad ninyo.", "Ano ang mas inaalala mo ngayon: laki ng unang bayad o kailan ito kailangan?"],
    ["🛝 “Sino ang sasama sa akin?” Iba pala ang tanong sa “saan.”", "🧒 GUSTO MO SIYANG MASAMAHAN. PAANO ANG MGA KAILANGAN MO RING TAPUSIN?", "May bagong larong ikinukuwento ang anak mo mula sa school.\nGumawa siya ng simpleng rules. May finish line daw, may ikot, at may kailangan kang abangan.\n“Pwede natin laruin mamaya?”\nTumingin ka sa relo. Kailangan mong may maihanda bago umalis para sa evening shift. Yung kasama mo naman, pauwi pa lang.\n“Kapag may makakasama sa iyo.”\n“Ikaw na lang, kahit saglit.”\nDoon ka napaisip. Ang hinahanap niya ay pagkakataong maipakita sa iyo ang laro. Ikaw naman, iniisip kung paano isisingit ang paglabas nang hindi may ibang responsibilidad na maiiwan.\nPareho kayong may gustong mangyari. Kailangan lang magtagpo ang oras ninyo. 🛝\nSa pagtingin ng bahay, madaling maging excited kapag may children's play area sa project plan.\nNaiisip mo agad ang energy na mailalabas ng bata at ang puwedeng maging bahagi ng hapon niya.\nPero para maging meaningful ang feature sa pamilya, may mga simpleng bagay na kailangan mong maintindihan. Sino ang sasama? Paano ang pagpunta at pagbalik? Anong rules ang relevant sa edad niya?\nKung hindi kasama ang mga iyon, puwedeng manatiling magandang idea ang after-school play kahit madalas ninyo itong banggitin.\nMay kurot din kapag palaging nauurong ang laro. Ayaw mong magbigay ng pangakong hindi mo matutupad dahil hindi mo naisama ang sarili mong oras sa plano.\nA useful play routine includes the child and the person responsible for supervision.\n💡 ISANG POSIBLENG HAPON ANG PAG-USAPAN MUNA.\nAnong activity ang gusto niya? Kailan may adult na puwedeng sumama? Ano ang kailangang matapos bago kayo umalis at anong oras dapat makabalik?\nKung kasama sa options ninyo ang Alara Village, may planned children's play area sa available project information. Puwede nating gamitin ang site plan para itapat ang questions sa routine ninyo.\nAng project ay nasa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite. Kailangan pang linawin ang current status at applicable access; hindi ibig sabihin ng planned play area na ready na itong gamitin.\n🧒 Magsimula sa larong gusto niyang ipakita sa iyo.\nIsama ang edad ng bata para malinaw kung anong activity at supervision questions ang relevant. Hindi natin ipagpapalagay ang equipment, suitability, o arrangement mula sa drawing.\nPagkatapos, sundan ang buong lakad ninyong dalawa: pagpunta, pagbabantay, at pagbalik. Tingnan ang relative location sa plan at ipa-check ang actual route at access details na kulang.\n🤝 Kasama sa plano ang oras mo.\nKung ikaw ang sasama, gamitin ang available mong oras bago ang shift at ang mga kailangang matapos sa bahay. Mas malinaw kung practical ang activity kapag may oras ding nakalaan sa pagbalik.\nHingin ang current project update at anumang confirmed usage details o rules. Kung wala pa, ilista ang kailangan balikan bago gawing regular na plano ang laro.\nYou can explain the possibility to your child without promising a routine before the details are known. Mas may basehan ang pag-uusap kung kailan mo siya posibleng masamahan at ano pa ang dapat alamin.\nPuwedeng maikling laro lang ang gusto ninyong maisingit. Puwedeng mas bagay sa rest day ang activity kapag napag-usapan na ang buong arrangement.\nMas malinaw kung bakit mahalaga sa inyo ang play area at kung anong sagot ang kailangan bago kayo umasa rito.\nYung “ikaw na lang, kahit saglit” ang puwedeng magpaalala kung bakit mahalaga sa inyo ang space: may gustong maglaro, at may gusto kang oras para makasama siya.", "Anong larong gustong ipasama sa iyo ng anak mo?"],
    ["🚪 Kasya ang cabinet. Bakit hindi mabuksan nang maayos?", "🪑 MAY SUKAT ANG GAMIT. MAY KAILANGANG PUWANG DIN ANG PAGGAMIT NITO.", "“Hawakan mo muna yung pinto.”\nInuusog ninyo ang shoe cabinet para makadaan ang dalang kahon ng kapatid mo.\nNoong inilagay ninyo roon, sakto ang sukat. Hindi lumampas sa wall. Maayos tingnan kapag nakasara ang lahat.\nPero kapag bubuksan ang cabinet, kailangan munang bahagyang isara ang main door. Kapag may nagsusuot ng sapatos, may naghihintay sa labas.\nMaliit na usog lang naman. Kabisado na ninyo kung sino ang tatabi.\nHanggang sa may dumating na may dalawang bitbit at hindi alam ang sistema ninyo.\n“Ay, sandali. Iurong muna natin ito.”\nNapatawa kayo. Pero naisip mo rin: sa susunod na bahay, gusto mong maisama sa plano ang ganitong eksena. 🚪\nMadaling masukat ang cabinet kapag nakasara. Mas mahirap alalahanin ang lahat ng galaw na kasama nito.\nMay door swing. May taong yuyuko para kumuha ng sapatos. May bag na nasa balikat habang may isang gustong dumaan.\nGanoon din sa ibang gamit. May drawer na bubuksan, upuang hihilahin, at storage na kailangang maabot nang hindi muna may ililipat.\nKapag ang comparison ninyo ay puro haba at lapad ng furniture, puwedeng mukhang okay ang arrangement hanggang sa may gumamit na.\nAt doon nagiging araw-araw ang adjustment. Hindi malaki sa isang pagkakataon, pero paulit-ulit sa oras na nagmamadali o pagod kayo.\nYou are choosing a place for the furniture and for the people using it.\n💡 SUBUKAN SA PLANO ANG GAMIT NA NAKABUKAS AT MAY TAO.\nIsang item muna ang piliin. Yung may pinakamalaking epekto sa ordinaryong galaw, o yung talagang gusto ninyong dalhin kapag lilipat.\nKung pinag-aaralan ninyo ang Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, puwede nating ilapat ang actual measurements sa available model plan.\nVeta, Zila, Raya, at Yana ang mga model references sa project information. Ang applicable plan at dimensions para sa option ninyo ang kailangan nating gamitin, nang walang hinuhulaang sukat.\n📏 Sariling measurements — Isama ang depth at ang puwang kapag bukas ang pinto o drawer. Kung may upuan, idagdag ang galaw kapag uupo at tatayo ang gumagamit.\n🚶 Totoong daanan — Sundan ang taong may dalang groceries, school bag, o laundry. May ibang experience ang pagdaan nang walang bitbit at ang pagdaan habang may inaasikasong pamilya.\n🔄 Ibang arrangement — Puwedeng pag-aralan ang orientation o placement para makita kung may setup na mas kaunti ang kailangang pag-usog. Ang idea sa papel ay kailangan pa ring itugma sa confirmed dimensions.\n🔎 Missing details — Ipa-confirm ang relevant room dimensions, openings, at applicable restrictions bago magdesisyong bibili, mag-aalis, o magbabago ng built-in furniture.\nA clearer layout check starts with a familiar inconvenience. Mas madali mong maipapaliwanag ang kailangan kapag alam mo kung sino ang laging naghihintay at anong gamit ang kailangang ilipat.\nHindi kailangang ilagay agad ang bawat gamit sa buong bahay. Kapag malinaw ang isang problemadong corner, may mas useful na kayong basehan para sa susunod.\nPuwedeng matuklasan na ibang placement ang worth subukan. Puwede ring may sukat na kailangan munang hingin bago makapagkumpara.\nSa susunod na makita mo ang maayos na entryway sa photo, maiisip mo rin ang pagdating na may dalawang bitbit. May puwang ba para sa gamit at sa taong gustong makapasok?", "Anong gamit sa bahay ninyo ang kailangang iusog bago may makadaan?"],
    ["📦 May renewal message na. Paano na yung plano mong lumipat?", "🗓️ PUWEDENG ITULOY ANG PAGPAPLANO KAHIT MAY TIMING NA HINDI PA SIGURADO.", "May tatlong bakanteng kahon sa ibabaw ng cabinet.\nTinabi mo sila pagkatapos dumating ang mga binili ninyo online. “Magagamit natin kapag lumipat,” sabi mo.\nWala pa namang final date. Pero matagal na ninyong pinag-uusapan ang pagbabago ng tirahan.\nIsang hapon, nag-message ang landlord tungkol sa susunod na lease period. Kailangan na raw malaman kung magre-renew kayo.\n“Ano na ang plano natin?” tanong ng kasama mo.\nBinuksan mo ang property notes. May target month kang naisulat, may school calendar, at may screenshot na hindi mo na maalala kung kailan nakuha.\nMay mga petsa. Hindi mo lang alam kung alin ang puwede talagang sandalan.\nBiglang parang mas mabigat ang tatlong kahon na nakatabi. 📦\nKapag may deadline ang kasalukuyang tirahan, madaling maramdaman na dapat may desisyon ka na rin tungkol sa susunod.\nPero magkaiba ang petsang kailangan mong sagutin sa landlord at ang timing ng property option na pinag-aaralan mo.\nKung pinaghalo sila, puwedeng maplano mo ang pag-alis mula sa assumption. Puwede ka ring mapagod at itabi ang buong home search kahit may impormasyon ka pang puwedeng linawin.\nKasama pa ang work schedules, school arrangements, at gastos kapag may overlap. May tanong ang bawat kasama dahil may bahagi ng routine nilang maaapektuhan.\nYou do not need every date settled to make the next planning conversation useful.\nAng unang goal ay malaman kung anong timing ang hawak mo na at anong timing ang kailangan pang hingan ng current confirmation.\n📅 MAGKAHIWALAY MUNA ANG “KAILANGAN NAMIN” AT “KAILANGAN PANG I-CONFIRM.”\nKung kabilang sa pinag-aaralan ninyo ang Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, puwede nating ituon ang inquiry sa option at milestone na relevant sa plano ninyo.\nHihingin ang current project updates. Walang kailangang ipagpalagay na completion o turnover date mula sa lumang screenshot o general project description.\nSa isang bahagi ng calendar, ilagay ang lease notice, school requirements, o work change na kailangan ninyong tugunan. Markahan kung alin ang fixed at alin ang puwedeng pag-usapan.\nSa kabilang bahagi, ilagay ang project timing na hawak mo, kasama ang source at date nito. Puwede nating itanong kung anong information ang current para sa option at ano ang tentative o subject to change. Ang projection ay hindi guaranteed move-in date.\nKapag magkatabi na, mas makikita kung may gap o overlap na kailangan ninyong paghandaan. Puwedeng may panahon na kailangan ng ibang living arrangement o dagdag na budget; hindi kailangang hulaan ang project schedule para mapangalanan ang concern na iyon.\nYou can see which decision needs an answer now and which part can wait for a project update. Mas may hahawakan kayong dahilan kapag pinag-usapan ang renewal, kaysa pareho kayong umaasa sa petsang hindi pa confirmed.\nKung hindi pa tugma ang timing, may dahilan kayong puwedeng balikan. Kung may update pang kailangan, specific na ang follow-up.\nPuwede ninyong ituloy ang pag-aaral ng location o layout habang malinaw kung anong timing ang hindi pa puwedeng gawing commitment.\nNakatabi pa rin ang mga kahon. Pero may mas malinaw nang usapan tungkol sa impormasyong kailangan bago magtakda ng petsa.", "Anong petsa sa lease, school, o work ang pinakamahirap baguhin sa plano ninyo?"],
    ["💬 Bakit tahimik si Nanay habang pumipili kayo ng bahay?", "💬 PAANO KUNG YUNG “KAYO ANG BAHALA” AY MAY HINDI PA NASASABI?", "Excited ang usapan sa video call.\nMay ipinapakita kang bahay sa screen. Gusto ng kasama mo ang itsura ng harap. Ikaw, tinitingnan kung saan puwedeng magtrabaho.\nSi Nanay, panay tango lang.\n“Ma, okay sa iyo?”\n“Oo naman. Kayo ang bahala.”\nPero pagkatapos ng call, nag-message siya nang hiwalay.\n“Anak, saan pala ako maglalagay ng mga gamit ko kung diyan?”\nDoon mo naalala ang maliit niyang cabinet, ang mga gamit sa pananahi, at ang oras ng pahinga niya sa hapon.\nKasama siya sa plano ninyong lumipat. Hindi pa pala siya kasama sa eksenang iniisip ninyo sa loob ng bahay. 💬\nMinsan, yung pinakatahimik sa pag-uusap ang may concern na hindi pa napapangalanan.\nMaaaring ayaw niyang makadagdag sa iniisip ninyo. Maaaring hindi niya alam kung anong tanong ang dapat itanong habang iba ang pinag-uusapan ng lahat.\nKapag puro features ang comparison, madaling umikot ang usapan sa preference ng taong may hawak ng phone.\nGusto ng isa ang location. Gusto ng isa ang layout. May kasamang iniisip kung saan magpapahinga, pero hindi niya maisingit sa usapan.\nHindi kailangang pare-pareho ang gusto ninyo para maging maayos ang pagtingin sa options.\nKailangan lang makita kung anong buhay ang inaayos ng bawat preference. A shared decision gets easier when people can explain the routine behind what they want.\n💡 ISANG ORDINARYONG ARAW MULA SA BAWAT TAO.\nPuwedeng maikling sagot lang: ano ang gusto niyang magawa nang mas komportable, at anong adjustment ang ayaw niyang laging ulitin?\nKung pinag-aaralan ninyo ang Alara Village, puwede nating gamitin ang available project information para itapat ang magkakaibang priorities sa iisang option.\nNasa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite ang Alara. Maaaring location information, model plan, o applicable payment details ang kailangan depende sa concern.\n👂 “Ano yung gusto mong magawa nang mas komportable?”\nKung tahimik na pahinga ang sagot, alamin kung anong oras at anong activity ang kasabay. Kung puwesto para sa pananahi, isama ang sariling gamit niya. Mas malinaw kung anong detalye ang hahanapin kapag may routine nang pinag-uusapan.\n“Kung ganito ang arrangement, okay ba sa iyo ang adjustment?”\nGamitin ang applicable floor plan para sa furniture at galaw, o location reference para sa biyahe. Pakinggan ang taong sasalo ng dagdag na lakad, paglipat ng gamit, o pagbabago ng schedule. Ipa-confirm ang kulang bago magbigay ng konklusyon.\nMay sagot ding hindi ninyo kailangang hulaan bilang pamilya. Ilista ang hindi malinaw sa available information para puwedeng humingi ng clarification sa Alara team nang wala pang pilitang final choice.\nYou can use that same set of priorities when comparing another option, so every family member's concern stays visible.\nMay pagkakataong lalabas na mas mahalaga pala ang isang simpleng arrangement kaysa sa feature na unang nakakuha ng attention ninyo.\nMay pagkakataon ding may tanong lang na kailangang masagot bago masabi ng tahimik na kasama kung ano ang tingin niya.\nSa susunod na call, puwede nang may sariling bahagi sa usapan si Nanay. May araw niya nang kasama sa plano.", "Sino sa mga kasama mong lilipat ang gusto mong mapakinggan muna tungkol sa kailangan niya?"],
    ["🔖 Naka-save ang Alara. Ano ang pumipigil sa unang tanong mo?", "🌱 PUWEDENG ISANG MAKABULUHANG TANONG MUNA ANG SIMULA NG HOME SEARCH.", "Naglilinis ka ng saved posts nang makita mo ulit ang Alara Village.\nNaalala mong may nagustuhan ka rito. Hindi mo lang agad masabi kung ang itsura ng bahay, ang idea ng community, o yung posibilidad na may ibang setup para sa pamilya.\n“Ito ba yung ipinakita mo dati?” tanong ng kasama mo.\n“Oo. Hindi ko pa lang nababalikan.”\nMatagal na pala ang save. Sa pagitan noon at ngayon, may school concern, may overtime, at may mga gastusing kailangang unahin.\nHindi naman nawala ang gusto ninyong sariling bahay. Hindi lang malinaw kung anong gagawin sa interes na iyon sa maikling oras na meron kayo. 🔖\nKapag nagsisimula pa lang, puwedeng magmukhang napakalaki ng unang hakbang.\nParang kailangan may final budget, alam na ang model, at may araw nang puwedeng ilaan para bumisita.\nKaya kahit may gusto kang malaman, binabalik mo muna sa saved folder. Baka mas ready ka na sa susunod na buwan.\nPero paano kung ang sagot sa isang tanong ang makakatulong para malaman kung worth it bang balikan ang option?\nHindi mo kailangang kumpletuhin ang buong plano para maintindihan kung ano ang tinitingnan mo.\nA useful first step should fit the question you already have and the time you can give it.\nPuwedeng matapos ang unang usapan na mas malinaw lang ang isang detalye. May pakinabang pa rin iyon sa pag-uusap ninyo sa bahay.\n💡 PUMILI NG ISANG BAGAY NA MAKAKATULONG SA SUSUNOD NINYONG USAPAN.\nPara sa Alara Village sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite, maaaring available model information, location details, o current payment reference ang kailangan mong tingnan muna.\nPuwede nating itugma ang reply sa concern mo habang nasa early planning stage ka. Hindi kailangang mag-reserve o magtakda agad ng site visit para magtanong.\n🏠 “Paano kaya yung setup namin?”\nSabihin ang activity o gamit na iniisip mo. Puwedeng tukuyin ang relevant available plan mula sa Veta, Zila, Raya, o Yana, para may reference kang babalikan kasama ang pamilya. Ang kulang na model details ay kailangan pa ring ipa-confirm.\n📍 “Paano yung regular na biyahe namin?”\nIbigay ang destination o bahagi ng commute na concern mo. Gamitin ang project location para malaman kung anong access information ang hahanapin at anong actual conditions ang kailangan pang i-check. May specific na ruta ka nang gustong maintindihan.\n🧾 “Ano muna ang kailangan naming paghandaan?”\nIturo kung unang amount, payment phase, o timing ang gusto mong maintindihan. Puwedeng hingin ang current applicable computation at ipaliwanag ang estimates at assumptions, para mas alam ninyo kung anong budget question ang pag-uusapan sa bahay.\nKung planned community feature ang unang nakakuha ng attention mo, puwede ring iyon ang banggitin. Alamin ang current status at kung ano ang hindi pa confirmed o operational bago ito isama sa inaasahang routine.\nOne clear answer can give your household a better starting point. It can also show you which question deserves attention next.\nBaka balikan ninyo ang floor plan pagkatapos. Baka may payment detail na gusto mong basahin nang magkasama. Baka sapat munang malaman na may kailangan pang update bago kayo maglaan ng mas malaking oras.\nSa ngayon, hindi kailangang lumampas doon ang usapan.\nKapag nakita mo ulit ang saved post, may pakay ka nang dala. May isang bagay kang gustong malaman para sa pamilya mo.", "Ano ang una mong gustong itanong tungkol sa Alara? Kahit isang sentence lang."]
  ],
  warm: [
    ["📐 Mas maluwag ba ang Veta, o mas naka-zoom lang ang screenshot?", "🏡 KUNG PAREHO ANG GAMIT AT ROUTINE, ALING LAYOUT ANG MAS BAGAY SA INYO?", "Pinrint mo ang Veta plan. Yung Zila, nasa phone ng kasama mo.\n“Mas okay yata itong isa,” sabi niya habang pinalalaki ang image. “Tingnan mo yung puwesto rito.”\nInilapit mo ang papel sa screen. Sa printed copy, maliit tingnan ang parehong bahagi.\n“Baka dahil magkaiba yung laki ng drawing?”\nNagkatinginan kayo. Kanina pa ninyo ikinukumpara ang luwag, pero hindi ninyo alam kung pareho ang scale ng hawak ninyo.\nMay preferred model na sana ang bawat isa. Ngayon, hindi ka sigurado kung practical difference ba ang nakita mo o presentation lang ng image. 📐\nAlam na ninyo ang kailangan: puwestong gagana sa mga gamit na dadalhin, at daanang hindi mahirap gamitin kapag sabay ang tao.\nKaya frustrating kapag pagkatapos ng mahabang pagtingin, “parang mas maluwag” pa rin ang pinakamalinaw na maipaliwanag mo.\nAyaw mong mamili dahil mas malaki ang screenshot. Ayaw mo ring balewalain ang layout na baka mas bagay sa inyo dahil hindi malinaw ang copy na unang nakita mo.\nAt kapag magkaiba na ang unang impression ninyo, madaling mapunta sa pagtatanggol sa sariling favorite ang usapan.\nYou already know what the space needs to do. A clearer comparison can help you see which questions the two plans actually answer.\n🔎 UNAHIN ANG PAREHONG URI NG REFERENCE.\nPara sa Veta at Zila ng Alara Village, puwede nating hingin ang available floor plans para sa options na pinag-aaralan ninyo. Linawin ang labels, scale, at dimensions para hindi laki ng image ang magdikta ng unang impression.\nHindi natin kailangang mag-assume na may particular na room feature o mas magandang clearance ang isang model. Ang available plan ang magiging simula ng pagsusuri.\nKapag pareho nang nababasa ang drawings, saka ilapat ang actual setup ninyo. These four checks can keep the discussion tied to daily use.\n🪑 Parehong gamit — Piliin ang furniture na may malaking epekto sa arrangement. Gamitin ang actual measurements nito sa parehong plans, kasama ang chair o drawer na gumagalaw kapag ginagamit.\n🚪 Parehong galaw — Sundan ang iisang activity, tulad ng pagpasok na may dalang grocery at paglalagay nito. Markahan kung saan may taong nakaupo o may pinto na kailangang buksan.\n📏 Parehong certainty — Kung may dimension sa isa pero wala sa kabila, hindi pa patas ang konklusyon. Ilista ang missing measurement at ipa-confirm para malinaw kung anong comparison ang posible ngayon.\n📝 Parehong notes — Sa bawat model, isulat ang proposed arrangement, adjustment na kailangan, at detail na kulang. Mas makikita kung sino ang laging tatabi o maghihintay sa setup, at kung komportable kayo sa kapalit ng preferred layout.\nAvailable model information can help narrow the questions; it cannot by itself prove how comfortable every setup will feel.\nKapag may kailangan pang linawin, doon puwedeng ituon ang follow-up sa Alara team bago kayo humingi ng mas maraming options.\nPagbalik ninyo sa printed plan at phone, puwede nang particular na galaw ang pag-usapan: saan dadaan ang may dalang grocery habang may nakaupo? Ang sagot, kung supported ng dimensions, ay mas useful kaysa kung alin ang mukhang mas malaki sa screen.\nPuwede pa ring magkaiba ang favorite ninyo. May pareho na lang kayong paraan para timbangin ang Veta at Zila nang mas maayos.", "Anong gamit ninyo ang gusto mong subukang ipuwesto sa parehong Veta at Zila plans?"],
    ["🎨 Raya o Yana: may silbi ba ang space kahit walang bisita?", "📐 ANONG GAGAWIN NINYO SA BAWAT BAHAGING ISINASAMA NINYO SA PLANO?", "May bagong hobby ang kasama mo: watercolor painting.\nSa kasalukuyan, nasa plastic box ang papel, brushes, at paints. Tuwing ilalabas niya, kailangan munang ayusin ang surface na gagamitin.\nHabang tinitingnan ninyo ang Raya at Yana, may itinuro siyang bahagi sa plan.\n“Puwede kaya rito yung painting setup?”\nIkaw naman, ini-imagine ang mga kamag-anak kapag may handaan. May sarili kang idea kung saan magkukuwentuhan ang mga bisita.\nPareho kayong may nakikitang magandang paggamit. Pero nang tanungin ninyo kung gaano kadalas mangyayari ang bawat isa, saka naging mas mahirap ang comparison.\nYung pagpipinta, ilang beses niyang gustong gawin sa isang linggo. Yung malaking gathering, paminsan-minsan lang.\n“Paano natin titimbangin?” tanong mo. 🎨\nHindi naman kailangang walang halaga ang bihirang activity. May saya ang makapagpatuloy ng family tradition at may silbi ang puwestong puwedeng gamitin kapag may bisita.\nPero may ibang bigat din ang routine na madalas mong ipagpaliban dahil laging may setup at ligpit bago masimulan.\nKapag label na “extra space” lang ang usapan, madaling maisama ang maraming possibilities nang hindi nakikita kung alin ang talagang gagamitin ninyo.\nAyaw mong may bahaging maganda sa imagination pero wala palang malinaw na gamit. Ayaw mo ring mapili ang arrangement na hindi komportable sa araw na kailangan mong gamitin ito.\nThe useful question is what each area would support, how often, and alongside which other activities.\n🗓️ BIGYAN NG ACTIVITY AT DALAS ANG BAWAT PROPOSED NA PUWESTO.\nSa paghahambing ng Raya at Yana sa Alara Village, puwede nating gamitin ang available model plans para ilista ang possible arrangements na gusto ninyong suriin.\nHindi natin ipagpapalagay na may dedicated hobby room, guest room, o particular na extra area ang alinman. Kailangan munang makita kung ano ang ipinapakita ng applicable plan.\n🎨 Magsimula sa isang gabing gusto niyang magpinta.\nSa parehong Raya at Yana plans, ilagay ang surface, upuan, at storage na kailangan. Isama ang materials na hindi pa puwedeng ligpitin para makita kung anong ibang routine ang makakasabay sa proposed setup.\nSaka ilapat ang araw na may bisita. Ilang tao ang realistic na inaasahan ninyo, saan sila dadaan, at anong regular arrangement ang kailangang baguhin para matuloy ang gathering?\nKung kailangang magpalit ng gamit ang isang area, sundan pati ang pagliligpit. May bubuhatin ba o materials na ililipat? Sino ang gagawa? Doon mas makikita kung kaya ninyong ulitin ang arrangement, kahit ordinaryong gabi lang.\n🧾 Space at applicable cost — Pag malinaw ang arrangements, saka itapat ang current model-specific computation at inclusions. Ipa-confirm ang dimensions o cost details na kulang bago magdesisyon kung may sapat na practical value para sa inyo.\nYou can value the gatherings and the quiet evenings differently while making room for what matters to each of you. Mas malinaw kung anong space ang may regular na silbi at anong flexibility ang gusto ninyong mapanatili para sa bisita.\nBaka may arrangement na pareho kayong gustong pag-aralan. Baka may isang bagay na kailangan pang sukatin bago makitang posible.\nPagkatapos, mas malinaw na kung anong gamit ang hinahanap ninyo sa Raya at Yana, pati sa mga araw na tahimik lang ang bahay at walang handaan.", "Anong madalas ninyong gawin sa bahay ang gusto mong bigyan ng puwesto sa Raya o Yana plan?"],
    ["🧾 Pareho ang computation. Bakit magkaiba ang buwan sa notes ninyo?", "📆 KAILAN TALAGA KAILANGAN ANG BAWAT HALAGA SA ALARA PAYMENT REFERENCE?", "May sariling budget sheet ang bawat isa sa inyo.\nIkaw, may column para sa mga gastos na sasagutin mo. Yung kasama mo, may listahan kung anong bahagi ang manggagaling sa kanya.\nPareho kayong gumagamit ng Alara computation na ipinasa sa chat.\nNang pagtabihin ninyo ang notes, may isang payment na magkaibang buwan ninyo nailagay.\n“Akala ko kasunod pa ito nung unang period,” sabi niya.\n“Akala ko doon pa lang magsisimula.”\nBinalikan ninyo ang file. May headings at dates, pero hindi pa malinaw sa inyo kung anong phase ang tinutukoy ng bawat amount.\nWalang nagbago sa computation. Magkaiba lang ang kuwento ng numbers sa dalawang budget sheet. 🧾\nNakakaalangan kapag may napaghatian na kayong responsibilidad pero hindi pa pala pareho ang pagkaintindi sa sequence.\nMay paydays kayong hindi magkapareho. May kasalukuyang bills na may sariling due dates. Kung mali ang buwan, puwedeng magmukhang may nakahanda kahit para sa ibang period pala ang naitabi.\nHindi mo gustong manghula, lalo na kung may financing assumptions o later payments na hindi pa lubos na naipaliwanag.\nPareho kayong gustong tumupad sa napaghatian. Kailangan lang pareho rin ang pagkaintindi sa kung kailan kailangan ang pera. A shared timeline can help you see which questions to resolve before assigning the amounts to your own budgets.\nPuwede ninyong bagalan ang paglalagay ng figures sa sariling sheets at unahin ang pag-unawa sa reference mismo.\n📋 BASAHIN ANG COMPUTATION AYON SA SEQUENCE NG MGA HAKBANG.\nPara sa Alara option na pinag-aaralan ninyo, puwede nating hilingin ang current applicable computation at ipa-explain kung anong model, reference date, at conditions ang sakop nito.\nKapag sample ang document, malinaw dapat kung anong bahagi ang example at kung ano pa ang nangangailangan ng confirmation. Hindi natin ipapangakong applicable na sa iyo ang financing terms na nakalagay sa sample.\nPuwedeng hatiin ang review sa apat na malinaw na tanong.\n🏠 Para sa aling option? — Tiyaking pareho ang model at specific reference na pinag-uusapan. Kung may bagong version, alamin kung alin ang current bago ilipat ang figures sa household notes.\n🗓️ Anong phase at kailan? — Tukuyin ang first applicable amounts, kasunod na period, at dates na nakasaad. Kung hindi malinaw ang start o transition, ipa-explain ang sequence bago kayo magtakda ng sariling schedule.\n🔎 Ano ang assumptions? — Itanong kung aling figures ang estimates, financing-dependent, o subject sa relevant evaluation at approval. Isama ang anumang charges o conditions na kailangang maunawaan para sa option.\n🤝 Paano ninyo ito paghahatian? — Kapag pareho na ang pagkaintindi, saka itapat sa income dates at existing obligations. Mas makikita kung saang period kailangan ng allowance bago kayo parehong umasa na may nakalaan na ang isa.\nKeep the original document beside your notes so the household plan stays traceable to the same source.\nKung may figure na wala pang malinaw na explanation, puwede munang lagyan ng pending label. Mas useful iyon kaysa parehong maglagay ng magkaibang assumption.\nPagbalik sa budget sheets, puwede nang ituro ang parehong payment line at period bago pag-usapan ang hatian. Mas madaling makita kung saan may gap at kung anong detail ang kailangang ipa-explain, kaysa magulat na magkaibang buwan pala ang pinaghandaan ninyo.\nHindi kailangang magmadali sa desisyon. Ang mahalaga, naiintindihan ninyo ang halagang pinag-uusapan, ang period na sakop, at ang detalye na kailangan pang kumpirmahin.", "Aling linya o due date sa Alara computation ang gusto mong unang ipa-explain?"],
    ["🚦 Okay ang route noong Tuesday. Paano sa araw ng ibang shift?", "🕒 KAYA BA NG LOCATION ANG LINGGONG TALAGANG INUULIT MO?", "May bagong shift schedule sa work chat.\nSa unang bahagi ng linggo, maaga ang pasok mo. Sa ibang araw, mas late kang makakauwi.\nBinuksan mo ang route notes mo para sa Alara. May isang biyaheng naitala, kasama ang transfers at oras ng pagdating.\n“Mukhang okay naman noong sinubukan natin,” sabi ng kasama mo.\n“Oo. Pero iba yung uwi ko sa Thursday.”\nTiningnan ninyo ang schedule. Yung sakay na balak mong gamitin, hindi mo pa na-check sa oras na iyon. Yung lakad sa pagitan ng mga sakayan, iba rin ang magiging kondisyon kapag gabi.\nMay useful ka nang observation. Hindi pa lang nito nasasagot ang buong workweek. 🚦\nMas specific na ngayon ang concern mo kaysa sa simpleng “accessible ba?”\nAlam mo na ang destination at may possible route ka nang pinag-aaralan. Ang hindi mo pa makita ay kung gaano ka-reliable ang arrangement sa iba-ibang oras ng trabaho.\nMahalaga iyon dahil may oras ka ring gustong makasama ang pamilya, may kailangang pahinga, at may gastos na kasama sa araw-araw na sakay.\nAyaw mong piliin ang location base sa pinakamadaling araw, tapos saka lang malaman ang tanong na dapat pala sa mas mahirap na schedule itanong.\nA weekday route review can build on the trip you have already checked and show where more evidence is needed.\n🗺️ GUMAWA NG MAGKAHIWALAY NA NOTES PARA SA MAGKAIBANG SCHEDULE.\nPara sa Alara Village, gamitin ang site location sa IMSO Township, Brgy. Malagasang II, City of Imus, Cavite bilang common reference.\nPuwede nating linawin ang available project access information at tukuyin ang routes o transport details na kailangan mong i-verify. Walang travel-time guarantee ang isang map estimate o isang dating observation.\nHindi kailangang ulitin agad ang lahat ng biyahe. Unahin ang schedule na may pinakamalaking tanong para sa iyo.\n🕒 Unahin ang Thursday na may late na uwi.\nI-check ang transport availability, transfers, at huling lakad sa oras na iyon. Isama ang access conditions at personal safety concerns na relevant sa iyo. Ang gustong malaman ay kung anong arrangement ang talagang maaari mong pag-aralan para sa gabing iyon.\nSaka balikan ang maagang pasok. Itala ang actual na oras ng alis na kailangan, paghihintay, at lakad hanggang destination. May allowance bang kailangan para hindi lahat ng delay ay habulin mo sa susunod na sakay?\nKung may alternative route, ilista ang cost, transfers, at conditions para magamit ito. Kung kailangang may makasabay, isama ang schedule niya bago umasa sa option.\nLagyan ng araw, oras, at context ang bawat observation. Markahan kung ano ang nakita mismo, galing sa current transport information, o hindi pa nasusubukan.\nYou can then weigh the location against the week you actually work. Mas malinaw kung aling araw ang nangangailangan ng mas maagang alis, ibang sakay, o dagdag na allowance sa gastos at oras ng pahinga.\nKapag may access detail na kulang mula sa Alara side, doon puwedeng ituon ang inquiry. Kung actual transport condition ang tanong, kailangan ng relevant route verification.\nSa pagtingin ninyo ulit sa shift calendar, may mas malinaw na kayong basehan kung aling biyahe ang komportable at alin ang kailangan pang suriin.\nMay pag-uusapan na kayong buong linggo, kasama ang araw na hindi pareho ang pasok at uwi mo.", "Anong oras ng pasok o uwi mo ang gusto mong unahing i-check mula sa Alara?"],
    ["🏊 Sunday swimming daw. Kasya ba sa totoong Sunday ninyo?", "💙 MAY LUGAR BA ANG SWIMMING SA WEEKEND NA KAILANGAN DIN NINYONG MAGPAHINGA?", "Binuksan ninyo ang Sunday calendar para magplano ng family time.\nMay grocery run sa umaga. May nakatakdang video call sa kamag-anak. Sa hapon, doon sana babawi ng tulog ang kasama mong may Saturday shift.\nNaalala mo ang planned clubhouse at pool sa Alara information.\n“Kung matuloy tayo roon, swimming tayo tuwing Sunday,” sabi mo.\n“Anong oras?” tanong niya.\nSimple lang ang tanong. Pero nang tingnan ninyo ang araw, doon ninyo napansing puno na pala ang weekend na iniisip ninyong libre.\nGusto ninyo pareho ang idea. Kailangan lang munang maintindihan kung anong arrangement ang posible. 🏊\nSa research stage, may features na madaling maisama sa dahilan kung bakit gusto mo ang isang community.\nNai-imagine mo ang family activity na hindi na kailangang planuhin bilang malayong outing. May excitement, lalo na kapag matagal na ninyong gustong magkaroon ng ganitong oras.\nPero kung magiging bahagi iyon ng comparison, may praktikal na tanong sa likod ng larawan.\nAno ang current status ng facility? Ano ang magiging applicable usage details? Paano ang supervision ng bata at oras ng adult na sasama?\nYou can value the possibility while keeping your expectations tied to confirmed information.\nHindi kailangan araw-araw o linggo-linggo ang isang activity para magkaroon ng silbi sa pamilya. Mas malinaw lang ang benefit kapag alam mo kung kailan at paano ninyo ito gustong gawin.\n🔎 PLAN, STATUS, AT SARILING SCHEDULE ANG PAGTABIHIN.\nPlanned facilities ang Alara clubhouse at pool sa existing project information. Hindi natin sila ituturing na completed, operational, o available nang gamitin nang walang current confirmation.\nPuwede nating hingin ang relevant project update at anumang confirmed access or usage information. Kung may details na hindi pa available, mananatili silang open questions sa comparison ninyo.\n📋 Current status — Alamin kung ano ang pinapakita ng plan at ano ang may dated project confirmation. Kung may projected milestone, linawin ang limitations nito bago isama sa family schedule.\n🏊 Intended activity — Sabihin kung family leisure, child supervision, o ibang use ang iniisip ninyo. Kailangan pang i-check ang applicable rules at facility details; hindi sapat ang rendering para masabing suitable ang particular na activity.\n🕒 Realistic frequency — Tingnan ang weekend kasama ang work recovery, errands, at ibang responsibilidad. Puwedeng occasional activity ang meaningful sa inyo, lalo na kung may adult na kailangang bumawi ng tulog bago muling magtrabaho.\n🗺️ Practical access — Gamitin ang site plan para alamin ang relative location sa home option. Ipa-confirm ang actual access, relevant arrangements, at anumang details na may epekto sa pagpunta at pagbalik.\nSa ganitong review, mas makikita kung anong value ang ibibigay ninyo sa planned pool habang may details pang hinihintay. You can keep the possibility in mind without rearranging Sundays around a facility whose status or usage rules are not yet confirmed.\nMay advantage ang malinaw na tanong: puwede mong ibahagi sa Alara team kung anong detail ang makakatulong, imbes na general request para sa lahat ng amenities.\nPagbalik sa Sunday calendar, puwedeng iba na ang usapan. Baka isang realistic na weekend activity ang gusto ninyong paghandaan, subject sa status at usage details na makukumpirma.\nHindi kailangang maging punong-puno ang Sunday para masabing nasulit ninyo ang community. Ang gusto ninyong timbangin ay kung may realistic na pagkakataong mag-enjoy nang may pahinga pa rin ang mga taong sasama.", "Anong detail tungkol sa planned Alara pool ang kailangan mong malaman bago ito isama sa weekend plans?"],
    ["🏀 May dalang bola. May malinaw na plano ba para sa laro?", "👟 PAANO PAPASOK ANG PLANNED TRI-COURT SA ACTUAL NA ACTIVITY NG ANAK MO?", "Inayos ng anak mo ang sapatos at bola sa tabi ng bag.\nMay mga kaklase siyang nag-aaya ng practice. Gusto niyang makasama kahit minsan pagkatapos ng klase.\n“Pwede kaya tayong may malapit na mapagpraktisan kapag lumipat?” tanong niya.\nNasa notes mo na ang planned Tri-Court ng Alara. Ipinakita mo ang pangalan sa project reference.\n“Tingnan natin kung anong details.”\nExcited na sana siyang ikuwento sa mga kaibigan. Pero napansin mong wala ka pang sagot kung anong activities ang applicable, ano ang status, o paano ang paggamit.\nMagandang possibility ang nakita ninyo. Hindi pa iyon confirmed na practice arrangement. 🏀\nKapag may sariling interest ang bata, mas nagiging konkreto ang pagtingin ninyo sa amenities.\nMay actual siyang gustong gawin, may oras pagkatapos ng klase, at may taong kailangang maghatid, magbantay, o sumabay pauwi.\nGusto mong suportahan ang interest niya. Ayaw mo ring magbigay ng expectation na naka-base lang sa pangalan ng isang planned facility.\nMay pagkakaiba ang “may ganitong feature sa project information” at ang pag-alam kung paano ito posibleng magamit ng pamilya.\nBago siya mag-aya ng mga kaibigan, puwedeng isulat muna kung anong practice ang gusto niyang gawin. That gives you a concrete activity to check against the confirmed project information, including the arrangements a parent would need to understand.\nPuwedeng doon magsimula ang mas specific na conversation tungkol sa Alara, lalo na kung malaking bahagi ng lifestyle comparison ninyo ang sports at after-school activities.\n📝 MAGDALA NG ACTIVITY QUESTION SA PROJECT REVIEW.\nSa available Alara information, planned ang Tri-Court. Puwede nating hingin ang current status at anumang confirmed details para malinaw kung ano ang may reference at ano ang kailangan pang alamin.\nHindi natin ipagpapalagay ang court configuration, sports equipment, booking system, o operating schedule. Kailangan ng applicable information bago magplano ng regular na paggamit.\n🏀 “Ganito yung practice na gusto niya.”\nSabihin ang sport o activity at kung household lang o may kaibigang iniisip na kasama. Doon puwedeng ituon ang questions tungkol sa confirmed uses, supervision, guest access, at applicable rules. Hindi natin huhulaan ang sagot mula sa pangalan ng court.\nPagkatapos, sundan ang hapon niya: uwi, snack, homework, practice, at balik sa bahay. Isama ang oras ng adult na sasama para makita kung gaano kalaking bahagi ng routine ang kailangang baguhin.\nSa site plan, tingnan ang planned location kaugnay ng home option at ipa-confirm ang access information. Kung hindi pa puwedeng makita o gamitin ang area, malinaw dapat iyon bago kayo bumuo ng regular na schedule.\nMas matitimbang ninyo kung gaano kahalaga ang planned Tri-Court sa home choice kapag ang activity mismo ang pinag-uusapan. You can see which details would make a difference to your child’s practice and to the adult helping make it possible.\nMay puwang pa ring mangarap ang bata tungkol sa practice. Kasabay noon, puwede mo siyang turuang maghintay ng malinaw na information bago mag-imbita o gumawa ng schedule.\nKung hindi pa confirmed ang isang detail, may maayos kayong follow-up na babalikan.\nKapag bumalik ang anak mo para magtanong tungkol sa practice, may maipapaliwanag ka nang malinaw: ito ang gusto ninyong gawin, ito ang alam sa plano, at ito ang kailangan pang alamin bago mag-aya.", "Anong laro o practice ang gusto mong ipa-check para sa planned Alara Tri-Court?"],
    ["🔎 Nasa rendering ang cabinet. Isasama mo na ba sa budget?", "🧾 ALING BAHAGI NG NAKIKITA MO ANG NASA ACTUAL NA ALARA INCLUSIONS?", "May kilala kayong gumagawa ng cabinets.\nNagpasabi ka na baka magtanong kayo ng estimate kapag mas malinaw na ang house plans. Ngayon, may Alara model kang gustong pag-aralan.\nIpinakita mo sa kasama mo ang interior image.\n“Baka hindi na natin kailangan magpagawa nito,” sabi niya habang itinuturo ang storage sa larawan.\nInalis mo sana ang item sa sarili ninyong budget list. Pero bago mo pindutin ang delete, tinanong mo kung may written detail kayong nabasa tungkol doon.\nWala pa pala. Ang naalala ninyo ay yung itsura.\n“Hanapin muna natin kung included.”\nBiglang naging mahalaga ang maliit na label sa image at ang specifications na hindi ninyo pa nabubuksan. 🔎\nKapag gusto mo na ang design, natural na isipin ang buhay sa loob nito. Nai-imagine mo ang sariling gamit sa mga shelf at kung anong hindi mo na kailangang bilhin.\nPero may epekto sa budget ang pagkakaiba ng illustrated setup, display item, at actual inclusion.\nPuwede kang maglaan para sa bagay na kasama pala. Puwede ring mawala sa listahan ang bagay na sarili ninyo palang ihahanda.\nMas mahirap kung magkaiba na ang inaasahan ng bawat kasama. Ikaw, iniisip mong may extra project pagkatapos. Siya, akala niya ganoon na ang matatanggap.\nYou can keep the design inspiration while checking which details belong to the applicable offer.\n📎 ITABI ANG IMAGE SA WRITTEN SPECIFICATIONS.\nPara sa Alara model na pinag-aaralan mo, puwede nating hingin ang current applicable turnover specifications o written inclusions at ituro ang detail na gusto mong maintindihan.\nHindi natin kailangan mag-assume ng finish, material, fixture, o built-in feature para sa Veta, Zila, Raya, o Yana. Dapat tugma ang reference sa exact model at offer na tinatanong ninyo.\nPuwede nating sundan ang isang item mula sa image hanggang sa written answer.\n🖼️ Source ng picture — Tukuyin kung rendering, illustration, model presentation, o ibang image ang hawak mo. Isama ang caption o relevant notes para malinaw ang context ng ipinapakita.\n📋 Applicable inclusion — Hanapin kung may written line na tumutukoy sa item. Kung general ang description o kulang ang detail, ipa-explain kung ano ang included at ano ang hindi pa confirmed.\n🧰 Sariling preparation — Pag malinaw na ang inclusion, saka ayusin ang listahan ng gusto ninyong idagdag. Mas may basehan ang estimate na hihingin sa gagawa ng cabinets kapag alam ninyo kung anong sariling project ang pinaglalaanan. Ang proposed changes ay kailangan pa ring itugma sa applicable property rules at actual dimensions.\n🗓️ Version at confirmation — Itala ang date at source ng specifications. Kung may magkaibang references, hingin kung alin ang current para sa option ninyo bago gumamit ng details sa sariling estimate.\nYou can then tell which costs belong in your own preparation list and which items already have written confirmation. Mas madaling magkasundo sa budget kung pareho ninyong alam kung ano ang inaasahang matatanggap at ano ang sarili ninyong gustong idagdag.\nKung hindi pa ma-confirm ang cabinet, puwede itong manatiling pending sa budget. Hindi kailangang agad bumili o alisin ang item sa plano.\nSa usapan ninyo ng gumagawa ng cabinets, may mas malinaw ka nang masasabi kung anong impormasyon ang hinihintay.\nAt sa pagtingin mo ulit sa rendering, may mas maingat na tanong kasabay ng “bagay ito sa atin”: ano ang may written confirmation para sa model na pinag-aaralan namin?", "Anong item sa Alara image ang hindi ka sigurado kung included?"],
    ["⚖️ Pareho ang monthly sa notes. Pareho rin ba ang sakop?", "🏠 PAANO MO MALALAMAN ANG LAMANG NG ALARA KUNG MAY KULANG SA KABILANG COLUMN?", "Gumawa ka ng simpleng comparison sheet para sa dalawang property.\nSa kaliwa, Alara. Sa kanan, yung option na ni-recommend ng kaibigan mo.\nPareho mong inilagay ang monthly figure na nakita sa available references.\n“Mukhang halos pareho lang,” sabi ng kasama mo.\nPero nang hanapin ninyo ang period na covered, hindi na ganoon kasimple.\nSa isang reference, may description ng payment phase. Sa isa, amount lang ang na-save mong bahagi ng post.\nMay floor plan kayo para sa Alara. Sa kabilang column, photos pa lang ng interior.\nMay ranking na sana kayo. Pero hindi pa pala pantay ang impormasyong pinagbasehan. ⚖️\nNakakatuksong punan ang kulang mula sa hula para lang matapos ang sheet.\nKung mas maikli ang commute estimate sa isang side, puwedeng biglang iyon ang lamang. Kung mas polished ang larawan sa kabila, puwedeng mas malaki ang tingin ninyo sa space.\nAng problema, kayo rin ang mag-aayos ng budget o routine kapag may lumabas na detail na hindi naisama. Nakakapagod magpaliwanag ulit kung bakit nagbago ang preference, lalo na kung akala ng pamilya ay malinaw na ang comparison.\nAyaw mong paulit-ulit palitan ang favorite dahil iba-iba ang natutuklasang impormasyon. Gusto mong makita kung aling difference ang may epekto sa budget at araw-araw na buhay ninyo.\nA fair comparison needs matching questions and a visible place for missing answers.\n📊 AYUSIN MUNA ANG COLUMNS BAGO ANG RANKING.\nPara sa Alara Village, gamitin ang exact model reference, current applicable computation, at available location and inclusion details. Para sa kabilang property, hanapin ang katumbas na klase ng information.\nHindi kailangang sabihing mas maganda ang isang option habang hindi pa malinaw ang magkabilang side. Puwedeng ang useful result ngayon ay malaman kung anong detail ang dapat pang hingin.\n🧾 Payments at conditions — Ipagtabi ang sakop na phase, dates, applicable amounts, at assumptions. Kung may missing charges o unclear financing terms sa alinman, markahan muna bago sabihing mas affordable ang isa.\n📐 Layout at sariling gamit — Gamitin ang available plans para sa parehong household requirement. Kung larawan pa lang ang nasa isang side, ilista ang plan o dimensions na kailangan para masuri kung paano magkakasya ang gamit at sabayang activities ninyo.\n🚦 Location at routine — Tingnan ang parehong destination at relevant schedule. Ang actual travel observations at transport details ay dapat may context para hindi maikumpara ang magaan na biyahe sa peak na araw nang walang paliwanag.\n📋 Inclusions at project status — Ihiwalay ang confirmed details sa illustrations at planned features. Magkaibang project stages o specifications can affect what each option means for your planning.\nFor the Alara column, puwede nating i-clarify ang source at applicability ng details na hawak mo. Ang kabilang side ay kailangan ding may sarili nitong current confirmation.\nKapag may kulang, puwedeng lagyan ng “pending answer.” Hindi kailangang maging zero o automatic disadvantage ang isang blankong cell.\nKapag pantay ang references, mas makikita kung anong difference ang mararamdaman ninyo: adjustment sa budget, oras sa biyahe, o setup na kailangang baguhin sa bahay. Mas madaling timbangin ang mga iyon kaysa palitan ang favorite sa bawat bagong photo.\nSa susunod na pag-usapan ang ranking, may dahilan na kayong puwedeng ipaliwanag sa bawat choice. May malinaw ding sagot na hinihintay bago ninyo ito baguhin.", "Ano ang una mong gustong ipagtabi sa Alara at sa kabilang property: budget, layout, o biyahe?"],
    ["📝 Naipaliwanag mo na raw. Bakit bumabalik pa rin ang tanong?", "💬 GUSTO NINYONG MAGKAINTINDIHAN KAHIT MAGKALAYO ANG NAGPAPLANO.", "May kapatid kang nasa ibang bansa na kasali sa pagtingin ninyo sa Alara.\nKapag may bagong information, ipinapasa mo sa chat. Minsan screenshot, minsan mahabang voice message pagkatapos ng work.\nAkala mo malinaw na ang tanong niya tungkol sa isang payment detail.\nPero sa susunod na call, tinanong niya ulit.\n“Hindi ba ito yung na-discuss natin?”\n“Oo, pero hindi ko makita kung saan galing yung sagot.”\nBinalikan ninyo ang chat. May forwarded file, may correction sa kasunod na message, at may explanation sa gitna ng voice note.\nNasa conversation ang pieces. Wala lang kayong isang malinaw na reference na parehong nababalikan. 📝\nKapag malayo ang kasama sa desisyon, mahalaga ang paraan ng pagpapasa ng information.\nHindi niya nakita ang screen noong may tumawag. Hindi niya alam kung anong detail ang tentative noong una at alin ang na-update pagkatapos.\nMinsan, pakiramdam mo inuulit mo na lang ang sarili mo. Sa side niya, nag-iingat lang siyang maintindihan ang bagay na may epekto rin sa plano niya.\nAyaw mong maging pagtatalo tungkol sa memory ang property research. Gusto mong pareho kayong makapagtanong mula sa malinaw at applicable na details.\nAn answer becomes easier to use when the question, source, and limits can be read together.\n📎 ISANG QUESTION, ISANG MAAYOS NA REFERENCE.\nPiliin ang concern na paulit-ulit bumabalik tungkol sa Alara. Isulat ito nang buo, kasama ang model o option at kung anong detail ang kailangang maintindihan.\nPuwede nating hingin ang current applicable written information o clarification sa Alara team. Kung may hindi pa confirmed, dapat kasama iyon sa sagot na ipapasa ninyo sa pamilya.\nHindi kailangang ulitin ang buong project overview kung isang specific na question lang ang nakakaharang sa pag-uusap.\n📝 Puwedeng isang maikling message ang ipasa sa kanya.\n“Ito yung tanong natin. Ito yung current reference. Ito yung explanation na applicable sa option.”\nKung payment detail ang concern, ituro ang line sa computation at ang period na tinutukoy. Kung inclusion o model detail, gamitin ang relevant specifications o plan. Isama ang date para hindi mahalo sa naunang material sa chat.\nSabihin din kung ano ang hindi pa confirmed. Kung may detail na kailangan pang i-check sa ibang relevant party, dapat makita niyang open question pa iyon.\nPanatilihin ang original reference kasama ng summary. Makakabalik siya sa context kapag may oras siyang magbasa, kahit tulog ka na at hindi agad makasagot sa chat.\nThat gives your sibling room to understand the answer before the next call. Mas kaunti ang kailangang hulaan sa tono ng voice message, at mas malinaw kung anong concern ang maaari pa niyang itanong.\nPuwedeng may bago pang concern matapos mabasa ang sagot. May progress pa rin dahil alam na ninyo kung aling bahagi ang nalinaw.\nSa susunod na call, puwede nang tumuloy ang conversation mula sa iisang reference.\nHindi mo na kailangang hanapin kung saang minuto ng voice message mo nabanggit ang detail. May sagot nang puwedeng balikan ng kapatid mo at ng ibang kasama sa plano.", "Anong tanong tungkol sa Alara ang gusto mong malinawan ninyong magkakapamilya?"],
    ["📋 Gusto mo pa rin ang Alara. Pasok pa ba sa napagkasunduan ninyo?", "✅ KASAMA PA BA SA PAGPILI ANG MGA BAGAY NA AYAW NINYONG ISAKRIPISYO?", "May maliit kayong note na ginawa noong nagsimula ang property research.\nTatlong bagay ang nakasulat: budget na hindi sasabay sa mahirap na buwan, workable na home setup, at location na masusuri sa actual work schedule.\nPagkatapos ng ilang linggo, marami na kayong nakita tungkol sa Alara.\nMay model na gusto ninyo. May planned community feature na excited ninyong maintindihan. May bagong photo na paulit-ulit binabalikan ng kasama mo.\nPero nang makita mo ulit ang unang note, napansin mong wala pa palang malinaw na status ang isang requirement.\n“Na-check na ba natin ito?”\nTahimik kayong tumingin sa listahan. Marami na ang alam ninyo. May essential detail pa ring hindi ninyo naitapat sa isang source. 📋\nGanoon minsan kapag lumalalim ang research. Dumarami ang interesting details at unti-unting natatabunan ang dahilan kung bakit kayo nagsimulang tumingin.\nHindi naman kailangang alisin sa consideration ang features na nagpapasaya sa inyo. May lugar ang personal preference sa pagpili ng bahay.\nPero kung may requirement na malaking epekto sa araw-araw, gusto mong malaman kung supported na ang expectation ninyo o may tanong pang kailangang sagutin.\nAyaw mong umasa sa magandang overall impression habang bukas pa ang concern na una ninyong napagkasunduang mahalaga.\nGusto ninyong makapili nang hindi nawawala ang dahilan ng paghahanap. You can stay interested in Alara while checking whether the available information supports the budget, routine, and location needs you agreed to protect.\n🗂️ BALIKAN ANG REQUIREMENTS, ISA-ISA.\nPara sa Alara option na pinag-aaralan ninyo, puwede nating itapat ang available model plan, current applicable computation, project location information, at relevant updates sa actual criteria ninyo.\nHindi kailangang gumawa ng complicated score. Puwedeng tatlong labels lang: may supporting information, kailangan pang i-check, at hindi tugma sa kasalukuyang requirement.\n💰 Budget requirement — Gamitin ang applicable amounts, payment phases, dates, at assumptions. Tukuyin kung anong household limit ang sinusuri ninyo at aling figure ang kailangan pang kumpirmahin bago magplano.\n🏠 Daily-use requirement — Ilapat ang importanteng furniture o activity sa model plan. Markahan ang missing dimensions at proposed arrangements na hindi pa napapatunayan ng available information.\n📍 Location requirement — Itapat ang site sa destinations at schedule na talagang kailangan ninyo. Ang route observations at transport conditions ay kailangang may relevant na oras at context.\n🌿 Lifestyle preference — Ilista ang features na may dagdag na value para sa inyo, kasama ang current status. Planned amenities should remain clearly identified so future possibilities do not become present-day assumptions.\nKapag may source sa tabi ng bawat requirement, mas madaling makita kung saan komportable ang pamilya at saan kulang pa ang sagot. May malinaw nang dahilan para balikan ang model plan o computation, kaysa ulitin ang buong review tuwing may bagong post.\nKung may requirement na hindi tugma, puwede ninyo itong kilalanin nang hindi pinipilit baguhin ang sariling limit. Kung pending pa, alamin kung anong answer ang makakatulong bago magbigay ng conclusion.\nMas may silbi ang susunod ninyong inquiry dahil may particular na criterion itong sasagutin.\nSa pagtatapos ng review, puwedeng manatili ang Alara sa shortlist, may detail na hihintayin, o may bahagi kayong pag-uusapan ulit bilang pamilya.\nAng malinaw, alam ninyo kung bakit. Kasama pa rin sa pagpili ang mga bagay na napagkasunduan ninyo bago dumami ang mga larawan at options.", "Anong requirement ang ayaw ninyong isakripisyo habang pinag-aaralan ang Alara?"]
  ],
  hot: [
    ["🤝 Gusto na ninyo ang Alara. Ano ang hindi mo pa masabing “okay”?", "💬 GUSTO MONG UMUSAD NANG ALAM MONG PAREHO KAYONG NAPAKINGGAN.", "Patay na ang TV, pero bukas pa rin ang notes tungkol sa Alara.\n“Kung ako, gusto ko na,” sabi ng kasama mo.\nTumango ka. May model na kayong pinag-uusapan. Na-review na ninyo ang location at may mga details nang naipaliwanag.\nPero nang itanong niya kung komportable ka na sa susunod na hakbang, hindi ka agad nakasagot.\n“May gusto pa lang akong malinawan.”\n“Ano?”\nSinubukan mong ikuwento. Nagsimula ka sa payment timing, napunta sa possible visit, tapos nabanggit mo ang isang model detail.\nPagkatapos, mas mahaba na ang usapan pero hindi pa rin malinaw kung alin talaga ang dahilan ng pag-aalangan mo. 🤝\nMinsan, malapit ka nang makapili pero nahihirapan kang pangalanan ang huling concern. Ayaw mong magmukhang binabawi mo ang lahat ng napag-usapan.\nKaya nasasabi mong “pag-isipan pa natin” kahit may partikular ka palang sagot na hinihintay.\nMahalaga iyon para sa inyong dalawa. Yung isa, baka akala niya kailangan mo ng panibagong project presentation. Ikaw, baka gusto mo lang malaman kung anong payment detail ang applicable sa exact option.\nThe next conversation can focus on that remaining question. You have already done the work of getting to know the project.\nSubukan mong tapusin ang pangungusap na ito sa sariling notes:\n“Mas magiging komportable akong pag-usapan ang next step kapag malinaw na sa akin ang…”\nPuwedeng date, condition, model detail, o bagay na kailangan mong makita. Hindi kailangang maganda ang pagkakasulat. Ang mahalaga, iyon ang concern na may epekto sa desisyon mo.\n📞 DOON NATIN ITUON ANG ALARA FOLLOW-UP.\nIbigay ang model o exact reference na pinag-aaralan ninyo, kasama ang tanong. Puwedeng humingi ng written clarification o mag-request ng maikling consultation, depende sa available arrangements at kung alin ang mas useful sa inyo.\nKung computation ang kailangan, dapat malinaw kung aling line at phase ang ipapaliwanag. Kung layout concern, dapat kasama ang applicable model plan. Kung visit, kailangang alamin kung anong bahagi ang maaari talagang makita.\nSabihin kung anong sagot ang kailangan mong maibalik sa pamilya. For example, puwedeng ang concern ay kung kailan applicable ang isang payment, para pareho ninyong maintindihan ang paghahandang kailangan bago umusad.\nHindi kailangang magsimula ulit sa buong Alara overview kung may specific detail na kayong gustong tapusin.\nSa pagtatapos ng follow-up, may tatlong bagay na magandang malinaw sa notes: ang tanong ninyo, ang sagot na may applicable reference, at anumang pending confirmation.\nKung may kailangan pang i-check sa ibang relevant party, dapat nakapangalan ang open item. Hindi kailangang punan ng pangako ang bahagi na wala pang verified answer.\nPagkatapos ng conversation, balikan ang pangungusap sa notes mo. Nasagot ba ang mismong dahilan ng pag-aalangan? Kung may pending detail, tukuyin kung ano ang hihinging confirmation at anong family decision ang nakadepende rito.\nA focused answer gives you something concrete to discuss together. Mas madaling sabihin kung handa na kayong umusad, o kung anong particular na tanong ang kailangang tapusin muna.\nSa susunod na magtanong ang kasama mo ng “okay ka na ba?”, may sarili kang malinaw na sagot. May concern kang naipaliwanag at may pagkakataon kang mapakinggan bago kayo magpasya.", "I-reply ang Alara model at yung isang tanong na kailangan ninyong masagot bago umusad."],
    ["💰 Kaya ang monthly. Yung unang mga buwan, nasuri na ba?", "🧾 MAY BAHAGI BA NG ALARA COMPUTATION NA HINDI PA KASAMA SA “KAYA NAMIN”?", "May check mark sa tabi ng monthly figure sa budget sheet ninyo.\nIlang beses ninyo iyong tiningnan. May regular na income, may listahan ng bills, at may amount kayong komportableng pinag-uusapan.\nPero bago isara ang sheet, bumalik ang kasama mo sa itaas.\n“Yung bago umabot dito, okay rin ba tayo?”\nDoon ka napahinto. Mas kabisado ninyo ang recurring figure kaysa sa unang sequence ng payments.\nMay sample computation kayong hawak. May bahagi ring hindi ninyo pa naitatanong kung applicable sa napiling Alara model.\n“Ito muna siguro ang linawin natin,” sagot mo.\nHindi na general affordability ang usapan. May isang phase na kailangan ninyong maintindihan bago masabing handa kayo sa plano. 💰\nMay ginhawa sa pagkakaroon ng amount na mukhang kasya. Kaya nakakaalangan ding balikan ang details na baka magbago sa unang impression ninyo.\nPero mas gusto mong malaman ngayon kung saan kailangang maghanda kaysa parehong mag-assume na pareho ang ibig sabihin ninyo ng “kaya.”\nThe useful next step is a current, model-specific computation that you can review from the first applicable amount through the later phases.\nPuwede mong simulan ang request nang diretso: “Ito ang model na pinag-aaralan namin. Ito ang phase na gusto naming maipaliwanag.”\nKung may budget range kang komportableng ibahagi, isama iyon sa request. Ituro rin kung unang amount, kasunod na bayad, o timing ang concern, para malinaw kung anong bahagi ng computation ang kailangan ninyong maintindihan.\n🧾 SA UPDATED REFERENCE, HANAPIN ANG BUONG SEQUENCE.\nAno ang unang amounts at para saan ang bawat isa? Kailan sila applicable? May iba pang charges o conditions bang kailangang maisama sa review?\nSaka tingnan ang kasunod na periods. Alin ang may confirmed schedule, alin ang sample, at alin ang nakadepende pa sa financing terms o relevant approval?\nWith those details beside the amounts, mas malinaw kung ano ang pinaghahandaan ninyong dalawa. May pangalan ang bawat phase at may tanong kayong puwedeng ituro kapag hindi pa malinaw ang conditions.\nKung may figure na estimate, dapat ganoon din ang label sa sarili ninyong budget. Kung may date na hindi pa fixed, huwag muna itong ituring na settled deadline.\n📆 PAGKATAPOS, ILAPAT SA PINAKAMASIKIP NINYONG BUWAN.\nPiliin ang period na may regular na obligasyong hindi ninyo kayang ipagpaliban. Isama ang school costs, household bills, o ibang recurring responsibilities na talagang relevant sa inyo.\nHindi kailangang ibigay ang buong personal expense list sa unang inquiry. Ang sarili ninyong calendar ang makakatulong makita kung anong amount o timing ang kailangang pag-usapan.\nKung may overlap, puwede ninyong ituro ang mismong payment line sa follow-up. Mas specific iyon kaysa sabihing alangan ang buong computation.\nIf the confirmed details do not fit your comfort level, useful pa rin ang sagot. Malinaw kung anong bahagi ang dahilan bago kayo gumawa ng commitment.\nKung tugma naman sa planning limits ninyo, may mas matibay na basehan ang check mark sa sheet.\nMas kampante mong makakausap ang pamilya kung alam ninyo ang unang mga buwan, pati ang regular na halagang una ninyong pinag-usapan. Kasama sa paghahanda ang bahay at ang mga responsibilidad na tuloy pa rin habang binubuo ninyo ang planong iyon.", "I-reply ang Alara model at payment phase na gusto mong ipa-explain sa updated computation."],
    ["📸 Nakapili na kayo sa screenshot. Current pa ba ang exact option?", "🔎 BAGO IBASE ANG SUSUNOD NA LAKAD SA POST, IPA-CHECK ANG PROPERTY NA TINUTUKOY NITO.", "Naka-favorite sa gallery mo ang isang Alara screenshot.\nIyon ang Alara reference na ipinakita mo sa pamilya. May particular na detail kayong nagustuhan, kaya iyon din ang binalikan ninyo nang pag-usapan ang next step.\n“Ito pa rin ba yung titingnan natin?” tanong ng kasama mo.\n“Oo,” sagot mo. “Ito yung napili natin.”\nPero nang hanapin mo ang original post, napansin mong luma na ang date. Hindi mo rin makita sa screenshot kung model presentation ba iyon o specific property option.\nBiglang may tanong bago ang plano: pareho pa ba ang tinutukoy ng saved image at ng current inquiry ninyo? 📸\nHindi naman nawawala ang dahilan kung bakit ninyo nagustuhan ang reference.\nAng kailangan lang malaman ay kung anong current information ang puwedeng iugnay rito. Model name alone does not establish exact unit details, applicable terms, or present availability.\nMahalaga iyon kapag may taong maglalaan ng leave o may pamilya nang naghahanda para sa susunod na usapan. Gusto mong maipakitang ang oras nila ay ilalaan sa option na may current information, at malinaw kung anong particulars ang kailangan pang i-check.\nAyaw mong ibalik sa umpisa ang lahat kung may nagbago. Gusto mong malaman kung aling bahagi ang pareho pa rin, alin ang na-update, at anong choice ang nasa harap ninyo ngayon.\n📎 ITO ANG PUWEDENG IPASA BAGO KAYO MAGDAGDAG NG PLANO.\nIsama ang screenshot o original post reference, petsa kung mayroon, at anumang model o unit identifier na nakikita mo. Idagdag ang detail na naging dahilan ng preference ninyo.\nPuwedeng ito ang unang sentence ng inquiry: “Ito ang reference namin, at ito ang gusto naming ipa-confirm bago magpatuloy.”\nPara sa Alara team, mas malinaw kung anong information ang dapat i-check. Para sa pamilya, mas madaling makita kung saan nanggaling ang sagot.\nMay dalawang posibleng direksiyon pagkatapos ng verification.\n🏠 Kung may current option na tumutugma sa reference, hingin ang applicable details para rito. Tiyaking pareho ang model, exact property reference kung mayroon, computation, at status bago gumamit ng information sa next-step planning.\nHuwag ipagpalagay na lahat ng nasa lumang post ay dala ng bagong confirmation. Magandang malinaw kung anong particulars ang na-verify sa oras ng inquiry.\n🔄 Kung iba na ang status o hindi available ang tinutukoy, puwedeng sabihin kung anong requirement ang gusto ninyong mapanatili. Kung may ibang option na maipapakita, saka iyon suriin sa sarili nitong current details.\nYou remain free to assess the alternative. Hindi kailangang ipalit agad ang isang model o unit dahil iyon ang bagong ipinakita.\nKung wala pang sapat na identifier para ma-check, maaari munang linawin kung anong additional reference ang kailangan. Mas mabuting may pending question kaysa maling property ang mapag-usapan.\nAvailability can change, kaya ang confirmation ay dapat may malinaw na context at petsa. Hindi ito awtomatikong hold o reservation.\nPagbalik mo sa naka-favorite na screenshot, puwede mo nang itabi ang current reply sa original reference. Mas malinaw kung ano ang pareho pa rin at kung may detail na nagbago.\nMay particular kayong nagustuhan. Sa verified update, mas may basehan kung anong option ang paglalaanan ninyo ng computation review o posibleng viewing, kasama ang anumang status na kailangan pang linawin.", "Ipadala ang saved Alara post o unit reference para ma-check ang current status nito."],
    ["📍 May araw na kayong libre. Ano ang dapat masagot sa Alara visit?", "👀 SULIT ANG PAGPUNTA KAPAG MALINAW ANG GUSTO NINYONG MAKITA AT ANG MAAARING IPAMAKITA.", "Approved na ang leave request mo.\nMay isang araw na tugma sa pahinga ng kasama mo, at nakahanap kayo ng puwedeng magbantay muna sa bata.\n“Pwede na nating itanong yung visit,” sabi niya.\nKinuha mo ang notebook. Sa dami ng nabasa tungkol sa Alara, mahaba na ang listahan ng gusto mong malaman.\nPero may isang concern na bumabalik: paano ang actual na paglapit sa property para sa kasama mong hindi komportable sa mahabang lakad?\nMay map ka na. May notes ka na rin. Gusto mo nang makita ang relevant na bahagi para mas maintindihan ang route.\n“Ito ang ayaw kong maiwang tanong pag-uwi,” sabi mo. 📍\nPinagbigyan ka sa leave. May naglaan ng rest day at may tutulong sa pagbabantay ng bata. Kaya gusto mong malinaw ang pakay bago umalis, lalo na kung may kasamang mahihirapan sa lakad na hindi pa ninyo alam ang conditions.\nAt kung may bahagi na hindi kayang sagutin sa actual visit, gusto mong malaman iyon habang may panahon pang maghanda ng ibang reference.\nA useful viewing request starts with the question the trip needs to answer.\nPuwede mong banggitin sa Alara team ang model o option na pinag-aaralan ninyo, preferred schedule, at priority concern. Itanong kung may visit na puwedeng i-arrange sa current project stage.\nAng location reference ay IMSO Township, Brgy. Malagasang II, City of Imus, Cavite. Ang actual meeting point, access arrangements, at available viewing scope ay kailangang kumpirmahin.\n🗓️ BAGO UMALIS\nAlamin kung anong unit o areas ang maaaring makita at kung relevant iyon sa concern ninyo. Kung particular na route, space, o model detail ang pakay, magandang may malinaw na sagot tungkol sa scope.\nSabihin din kung may kasama kayong may specific access needs. Hindi dapat ipagpalagay na ang lahat ng nasa plan o brochure ay accessible na sa araw ng visit.\nKung may hindi pa puwedeng makita, puwedeng hingin kung anong current written information o ibang reference ang available. Mula roon, kayo ang makakapagpasya kung meaningful pa ang trip sa schedule ninyo.\n👀 HABANG NASA VISIT\nGamitin ang priority concern bilang guide. Ihiwalay ang actual na nakita sa paliwanag tungkol sa plan o future arrangement.\nKung may hindi pa malinaw na measurement, status, o inclusion, ilista ang tanong at relevant reference. You can appreciate the property while keeping the limits of what you have seen clear.\nHindi kailangang sagutin ng photos ang lahat. Mas useful ang isang observation na may context kaysa maraming kuhang hindi maikonekta sa concern ninyo.\n📝 PAGKATAPOS\nBalikan ang unang tanong sa notebook. Ano ang nasagot? Ano ang kailangan pa ng written follow-up? May ibang concern bang lumabas dahil sa nakita ninyo?\nPuwedeng may enough information na para sa susunod na family discussion. Puwede ring may detail pang kailangang kumpirmahin bago kayo magdesisyon.\nGamitin ang findings para piliin ang susunod na action: ipa-confirm ang isang measurement, linawin ang access detail, o balikan ang option kasama ang pamilya. May saysay ang trip kapag may particular na concern na mas naintindihan ninyo.\nAng gusto ninyo, may malinaw na maiuuwi: isang concern na mas naintindihan, isang observation na may basehan, at isang pamilya na mas handang mag-usap tungkol sa next step.", "I-reply ang preferred viewing day at ang isang bagay na gusto mong makita para ma-check ang posibleng arrangement."],
    ["📂 May listahan ka na. Para ba iyon sa mismong Alara step mo?", "🗃️ MAS MAGAAN MAGHANDA KAPAG ALAM MONG TAMANG REQUIREMENTS ANG INUUNA MO.", "“Paki-forward nga ulit yung requirements.”\nTinawagan ka ng kasama mo habang nag-aayos siya ng oras para sa ilang errands.\nMay folder na siya. May listahan ka rin sa phone, galing sa dating property inquiry ng kakilala mo.\nIbibigay mo na sana nang makita mong walang model, financing route, o stage na nakalagay sa saved copy.\n“Sandali. Ipa-check muna natin kung ito yung para sa atin.”\n“Buti na lang,” sagot niya. “Akala ko kukunin ko na lahat bukas.”\nInteresado na kayong umusad sa Alara discussion. Ang ayaw ninyo ay maubos ang oras sa paghahanda para sa maling process o mas huling step. 📂\nMay relief sa pagkakaroon ng checklist. Parang may nahahawakang concrete na gagawin pagkatapos ng maraming usapan tungkol sa model at budget.\nPero kung hindi applicable ang listahan, puwedeng may record na makuha nang masyadong maaga, may item na hindi pala kailangan sa stage ninyo, o may tanong na hindi ninyo naitanong sa tamang tao.\nKasama rin ang oras ng kapamilyang tutulong. May leave, pila, at lakad na kailangang itugma sa sariling responsibilidad niya.\nThe right checklist helps you turn that willingness into a practical plan. Mas madaling humingi ng oras sa kapamilyang tutulong kapag malinaw kung anong record ang kailangan, para saan, at kailan ito applicable.\nKaya bago kayo magpalit ng buong schedule, puwedeng unahin ang paghingi ng applicable Alara requirements.\nAng request ay maaaring simple: model o option, process stage na pinag-uusapan, at financing route kung may relevant nang napili o tinatanong.\nKung hindi pa malinaw ang route, sabihin iyon. Puwedeng unang clarification mismo kung para saan ang checklist na ibibigay.\n📌 ALIN ANG KAILANGAN NGAYON?\nIpa-explain kung anong items ang para sa initial inquiry o review at alin ang kailangan lamang sa susunod na formal stage. Huwag munang ipagpalagay na pareho ang requirements ng lahat ng buyers at options.\nKung may item na matagal ihanda, magandang malaman kung kailan ito applicable. Any validity period, form requirement, or submission condition should come from the current instructions for your case.\n📌 ANO ANG PUWEDENG IHANDA MAMAYA?\nMay mga records na maaaring hindi pa kailangan sa kasalukuyang discussion. Kapag malinaw ang sequence, puwede ninyong planuhin ang errands ayon sa priority at applicable timing.\nGamitin ang checklist na na-confirm para sa mismong step ninyo. Kung may item sa lumang listahan na wala rito, ipalinaw muna kung kailangan ba iyon at kailan, bago maglaan ng lakad o bayad sa pagkuha.\n📌 SAAN AT PAANO ISUSUMITE KUNG KAILANGAN NA?\nIpa-confirm ang official receiving channel, applicable format, at kung sino ang maglilinaw ng incomplete items. Hindi kailangan mag-attach ng personal records sa unang reply para lang mag-request ng checklist.\nKapag may maayos nang reference, puwede ninyong lagyan ng labels ang folder: applicable now, prepare later, at question to confirm.\nThe checklist can then become a practical plan for the people helping you, with fewer assumptions about what comes next.\nSa susunod na tumawag ang kasama mo, may malinaw ka nang maipapasa.\nMay maayos na kayong plano para sa errands: ano ang uunahin, ano ang ihahanda sa applicable na stage, at anong tanong ang kailangan pang sagutin. Mas madaling umusad kapag pati ang taong tumutulong sa iyo ay alam kung para saan ang bawat lakad.", "I-reply ang Alara option at step na pinag-uusapan ninyo para mahingi ang tamang requirements."],
    ["✍️ “Ituloy na natin.” Pareho ba kayo ng ibig sabihin?", "📋 BAGO PUMIRMA O MAGBAYAD, GUSTO NINYONG MALINAW ANG PINAPASUKAN NINYO.", "“Kung malinaw na, pwede nating ituloy,” sabi ng kasama mo.\nMagandang pakinggan pagkatapos ng maraming family discussions. Pero bago ka sumagot, may tanong ka pa.\n“Kapag sinabing ituloy, ano mismo ang gagawin natin?”\nMay form bang rerepasuhin? May payment bang applicable? May terms bang kailangan muna ninyong basahin nang magkasama?\nPareho kayong willing pag-usapan ang reservation process para sa Alara. Gusto mo lang siguraduhing pareho ang naiintindihan ninyong next step.\nAyaw mong may isang taong akala ay inquiry pa lang habang yung isa ay may inaasahan nang formal commitment. ✍️\nMalaking bagay ang enthusiasm ninyo. May effort na kayong inilaan sa pagpili at may future routine na kayong nai-imagine.\nKasabay noon, may value ang paghinto para maintindihan ang action bago ito gawin.\nMinsan, nahihiyang magtanong ang buyer kapag malapit na sa decision. Baka isipin ng iba na hindi pa pala siya ready, o baka mukhang bumabalik sa mga bagay na dapat alam na niya.\nPero may mga tanong na nagiging relevant lamang kapag formal process na ang pinag-uusapan.\nYou can be interested in moving forward and still want a clear explanation of the terms you are being asked to review.\nPara sa Alara option ninyo, puwedeng hingin ang current written reservation process at applicable documents. Walang dapat ipagpalagay na amount, deadline, hold period, o guaranteed outcome mula sa general description.\nMas madaling basahin ang process kapag may malinaw na sequence ng mga action.\nUna, ano ang rerepasuhin?\nTiyaking identifiable ang property o option at applicable terms na tinutukoy ng documents. Kung may discrepancy sa model, computation, o reference na pinag-usapan ninyo, magandang ipaliwanag iyon bago kayo magpatuloy.\nIkalawa, ano ang ibig sabihin ng bawat action?\nIpa-explain kung kailan applicable ang form, signature, payment, o ibang requirement. Alamin kung anong responsibility o condition ang kasama sa hakbang na iyon, ayon sa current written terms.\nIkatlo, anong acknowledgment o record ang matatanggap?\nPuwedeng itanong ang applicable official payment instructions, receiving channel, at documentation. Ang sagot ay dapat tumugma sa process para sa exact option, nang hindi umaasa sa dating transaction ng ibang buyer.\nAt kung magbago ang plano ninyo, ano ang nakasaad?\nKung relevant, hingin ang written explanation ng applicable cancellation, refund, or other conditions. Hindi natin sila ilalarawan bilang automatic o pare-pareho; kailangan ninyong basahin ang terms na aktuwal na ibibigay.\n📖 BIGYAN NG PUWANG ANG PAGBABASA NINYONG DALAWA.\nMarkahan ang linyang hindi malinaw. Puwedeng iyon ang isang tanong sa follow-up, kasama ang document reference para specific ang explanation.\nYou want to understand what each action means before doing it. Mas kampante kayong mag-uusap kung pareho ninyong nabasa ang responsibilities, applicable amounts, at conditions, at may malinaw na explanation sa mga linyang tinanong ninyo.\nKung may pending confirmation, pangalanan ang detail at hingin ang applicable written clarification. Kapag malinaw na iyon, saka pag-usapan kung handa kayo sa action na nakasaad, kasama ang conditions na binasa ninyo.\nKapag sinabi ulit ng kasama mo ang “pwede nating ituloy,” mas malinaw na kung anong ibig sabihin ninyo.\nMay action kayong naintindihan, terms na nabasa, at desisyong pinag-usapan nang may sapat na paliwanag.", "I-reply ang Alara model para ma-request ang current written reservation process at applicable terms."],
    ["🪑 Parehong kasya sa papel. Saan mas kaunti ang kailangang umusog?", "🏡 ALING LAYOUT ANG MAS MADALING GAMITIN KAPAG PAGOD NA KAYONG LAHAT?", "Dalawa na lang ang Alara plans na pinag-uusapan ninyo.\nMay sukat ka na ng sofa, dining table, at malaking gamit na gusto mong dalhin. Parehong mukhang possible ang arrangements sa papel.\n“Kung pareho namang kasya, ito na lang?” tanong ng kasama mo.\nItuturo mo na sana ang favorite mo nang mapatingin ka sa kasalukuyang sala.\nMay nakaupo sa sofa. May batang nakabukas ang bag sa sahig. May dumaan na may laundry basket at bahagyang tumagilid para hindi makasagi.\nWalang gumalaw na furniture. Pero nag-adjust ang taong dumaan.\n“Isa pa palang check,” sabi mo. “Yung may gumagamit na.” 🪑\nSa stage na ito, hindi mo na kailangan ng maraming bagong floor plans. May shortlist ka na at malinaw ang mga gamit na kasama sa plano.\nAng gusto mong malaman ay kung anong everyday adjustment ang kapalit ng bawat arrangement.\nMay adjustment na okay lang sa inyo. May adjustment na madaling pagtiyagaan minsan pero mahirap ulitin habang pagod, may dalang gamit, o nagmamadali ang pamilya.\nThat difference can matter even when both layouts appear to fit the same furniture.\nKaya bago ituring na final ang preference, puwedeng suriin ang isang ordinaryong galaw sa dalawang applicable Alara model plans.\nIsang maselang eksena lang muna. Halimbawa, may nakaupo, may bubuksang storage, at may taong kailangang dumaan sa parehong oras.\n📏 SA UNANG PLAN, ISULAT ANG NANGYAYARI.\nSaan nakapuwesto ang furniture? Gaano kalayo ang kailangang hatakin ang chair? May pinto o drawer bang babangga sa proposed arrangement?\nMarkahan kung sino ang tatayo o maghihintay. Kung hindi sapat ang available dimensions para masagot iyon, ilista ang missing measurement sa halip na hulaan ang clearance.\nPagkatapos, ilipat ang parehong eksena sa ikalawang plan. Panatilihin ang parehong furniture measurements at activities para meaningful ang comparison.\nHindi kailangang maging drawing expert para maipaliwanag ang concern. Puwedeng simpleng note na “dito may kasabay na daraan habang ginagamit ang upuan.”\n📝 NGAYON, PAGTABIHIN ANG ADJUSTMENTS.\nSaang arrangement ang komportable ang bawat gumagamit? Alin ang may proposed workaround? Alin ang hindi pa masabi hangga't wala ang applicable measurement o model clarification?\nPuwedeng humingi ng tulong sa Alara team para i-review ang references at tukuyin ang details na kailangan pang ipa-confirm. Hindi dapat ituring na verified ang sariling sketch kung kulang ang project dimensions.\nIf an observation needs an in-person check, ask whether it can be examined within the available viewing scope. Hindi lahat ng question ay masosolusyunan ng photo o plan lamang.\nKapag napansin mo kung sino ang laging tatabi, mas personal na ang layout choice. Naiisip mo ang uwing pagod, ang dalang basket, at ang kapamilyang gusto mo ring makakilos nang komportable sa bahay.\nPag malinaw na ang dimensions at adjustments, itapat ang findings sa dalawang models. Alin ang may setup na komportable ninyong ulitin? Kung may natitirang concern, iyon ang particular na detail na ipa-review bago ninyo tapusin ang comparison.\nAng mahalaga, alam ninyo ang dahilan bago pumili. May buhay na sa loob ng comparison, kasama ang mga kilos na araw-araw ninyong uulitin.", "I-reply ang dalawang Alara model references at isang furniture item na gusto mong isama sa final layout check."],
    ["🗓️ May school date na. May confirmed na Alara timing na rin ba?", "📆 BAGO BAGUHIN ANG FAMILY CALENDAR, LINAWIN KUNG ALING PETSA ANG MAAARING SANDALAN.", "May reminder ka para sa school enrollment.\nNaka-save rin ang posibleng work transfer ng kasama mo. Kapag matuloy iyon, may adjustment sa pagpasok at pag-uwi ninyo.\nSa gitna ng calendar, may kulay berdeng note: “Possible move.”\nAlara ang option na matagal na ninyong pinag-aaralan. May project timing kayong naitanong dati, pero hindi ka sigurado kung current pa ang hawak ninyong reference.\n“Ililipat na ba natin yung school plans?” tanong ng kasama mo.\nTumingin ka sa berdeng note.\n“Ipa-update muna natin yung project details bago tayo mag-base rito.”\nIsang kulay lang sa calendar ang possible move. Pero maraming taong maaapektuhan kapag itinuring ninyo itong sigurado. 🗓️\nMay excitement sa pag-aayos ng bagong routine. Kasabay noon, may responsibilidad sa mga petsang hindi madaling baguhin.\nMay school arrangements, notice sa kasalukuyang tirahan, at trabaho ng mga kasama. Ayaw mong pagurin ang pamilya sa magkakasunod na adjustment na nakabatay pala sa tentative information.\nYou are ready to plan more specifically. That makes the quality of the timing information more important, especially for the exact Alara option you are considering.\nHumingi ng current timing update para sa Alara option bago baguhin ang move-related arrangements. Mas specific na ngayon ang inquiry: may family date kayong kailangang itapat sa project information.\nIbigay ang model o property reference at ang family date na kailangan ninyong pagbasehan. Sabihin kung anong decision ang nakadepende sa answer, para malinaw kung anong milestone ang relevant.\n📅 TATLONG PETSA ANG PAGHIWALAYIN SA NOTES.\nAng una ay deadline ninyo mismo.\nIto ang school, work, lease, o ibang household date na may sarili ninyong confirmation. Itala rin kung may flexibility at kung saan kailangang magtanong tungkol doon.\nAng ikalawa ay project milestone na may current reference.\nHingin kung anong timing ang applicable sa Alara option, kailan na-update ang information, at anong conditions o dependencies ang kasama. Kung projection ito, dapat malinaw ang pagiging tentative nito.\nAng ikatlo ay sariling target ninyo.\nIto ang petsang gusto sana ninyong magamit para sa paglipat o paghahanda. Puwedeng meaningful ito sa pamilya kahit hindi pa ito confirmed project date.\nWhen the three are separated, you can see where a household target depends on information that still needs confirmation.\nKung may gap, puwede ninyo itong pag-usapan bago gumawa ng practical arrangements. Kung may overlap, mas malinaw kung anong part ang kailangan ng budget, flexibility, o further inquiry.\nHingin kung aling milestone ang may current basis at anong conditions ang nakakaapekto sa timing. Kung tentative pa ang completion o turnover information, ilagay iyon sa notes bilang projection upang hindi maging fixed na pangako sa sarili ninyong calendar.\nKung wala pang sapat na confirmation para sa fixed family deadline, puwedeng iyon mismo ang maging importanteng finding ng review.\nMay silbi ang malinaw na limitation: mapag-uusapan ninyo kung anong arrangement ang kailangang panatilihin o paghandaan, sa halip na magpalit agad ng school o housing plans dahil lang may target date sa notes.\nPagbalik sa calendar, baka manatili muna ang label na “possible move.” May mas malinaw nang paliwanag sa likod nito.\nAlam ninyo kung anong petsa ang hawak ninyo, anong sagot ang hinihintay, at anong family decision ang hindi muna ibabase sa assumption.", "I-reply ang Alara option at family date na hindi ninyo basta mababago para mahingi ang timing update."],
    ["💭 Maliit na detail lang daw. Bakit ayaw mo pa ring palampasin?", "🔎 KUNG MAY EPEKTO SA PLANO NINYO, MAY HALAGA ANG HULING TANONG MO TUNGKOL SA ALARA.", "Tapos na sana ang family discussion nang may pahabol ang kasama mo.\n“Yung part na iyon, kasama ba talaga?”\nMay finish sa Alara image na naalala niya. Hindi naman iyon ang dahilan kung bakit kayo unang na-interes sa model.\nPero kung sarili ninyo palang ihahanda, may epekto sa listahan ng gastos at sa arrangement na gusto ninyong gawin pagkatapos.\n“Maliit lang naman,” sabi mo muna.\nTahimik siya sandali. “Oo. Gusto ko lang alam natin.”\nNa-realize mong hindi niya gustong pahabain ang usapan. Ayaw lang niyang may bagay na pareho ninyong inaasahan pero walang malinaw na confirmation. 💭\nKapag marami nang nasagot tungkol sa isang property, parang nakakahiya nang bumalik para sa isang maliit na detail.\nMinsan, gusto mo na ring matapos ang research. Kaya madaling sabihing saka na lang, o baka ganoon na rin ang actual na ibibigay.\nPero may mga detail na maliit sa photo at malaki sa sariling plano. Puwedeng makaapekto sa bibilhing gamit, preparation budget, o kung kailan ninyo maiisip na usable ang isang setup.\nThe question deserves an answer that applies to the model and offer you are reviewing.\nIturo ang isang detail na may epekto sa plano ninyo at ipa-confirm iyon. Kapag malinaw kung bakit mahalaga, mas madaling ituon ang reply sa actual inclusion o specification na kailangan ninyong maintindihan.\nHalimbawa: “Ito ang nakita namin sa reference. Gusto naming malaman kung applicable inclusion ito sa option na pinag-uusapan.”\n📎 DALA ANG SOURCE, MAS MADALING MAGTANONG.\nIsama ang image, caption, model reference, o document line kung saan nanggaling ang expectation. Puwedeng makatulong ang screenshot na may context kaysa cropped na detail lang.\nPara sa Alara team, malinaw kung anong item ang tinutukoy. Para sa inyo, mas madaling matiyak na ang reply ay tungkol sa parehong bagay.\nHingin ang current written inclusion, specification, o applicable clarification. Kung may magkaibang versions, itanong kung alin ang relevant sa exact option.\nHindi dapat maging substitute ang rendering sa written particulars. Kung illustration o display ang source, kailangan pa rin ang explanation kung ano ang applicable sa property na pinag-aaralan ninyo.\nPag may sagot na, tatlong posibleng epekto ang puwedeng pag-usapan sa bahay.\n✅ Kung confirmed na included, itala ang supporting reference at relevant conditions. Puwede ninyong i-update ang sariling preparation list ayon sa malinaw na information.\n🧾 Kung hindi included, tingnan kung kailangan talaga ninyo iyon agad at kung may epekto sa budget o chosen arrangement. Anumang proposed addition ay kailangan ding i-check laban sa applicable rules at actual details.\n❓ Kung hindi pa ma-confirm, panatilihin itong open item. You can decide how much that uncertainty matters before taking a further step.\nHindi kailangang pareho ang bigat ng bawat maliit na concern. Ang mahalaga, may pagkakataon kayong timbangin ito nang may sapat na paliwanag.\nSa susunod na magtanong ang kasama mo, puwede mong ipakita ang applicable answer sa halip na manghula.\nMas magaan ang susunod na usapan kapag alam ng kasama mo na pinakinggan mo ang concern niya. May answer kayong puwedeng basahin nang magkasama, o may malinaw na open item na titimbangin bago ituloy ang plano.", "Ipadala ang Alara image o document at ituro ang detail na gusto mong ipa-confirm."],
    ["✅ Kung may isang gagawin kayo ngayon tungkol sa Alara, alin ang may silbi?", "🌿 PUMILI NG HAKBANG NA MAY MALINAW NA MAIUWI SA PAMILYA.", "“Ano ang gusto nating gawin pagkatapos nito?”\nIyon ang tanong ng kasama mo matapos ninyong balikan ang Alara notes.\nMay mga check mark na. May tanong pang nakabilog. May dalawang screenshots na gusto mong ipa-update.\nAlam na ninyo kung bakit kasama ang Alara sa options. Naipaliwanag na rin ninyo sa isa't isa ang parts na gusto at ang concerns na hindi puwedeng balewalain.\nPero kapag “next step” na ang usapan, parang sabay-sabay bumabalik ang lahat ng posibleng gawin.\nComputation ba? Visit? Isa pang project update? Kailangan bang matapos ang tatlo bago kayo makausad?\nInilapag mo muna ang phone.\n“Ano ba yung sagot na may pinakamalaking epekto sa desisyon natin?”\nIbang tanong iyon. Mas madali ninyong natukoy kung ano ang uunahin. ✅\nSa dulo ng mahabang research, nakakapagod magdagdag ng activity na hindi malinaw ang purpose.\nMay pamilya kang gustong bigyan ng maayos na explanation. May oras at budget ka ring iniingatan habang pinag-aaralan ang malaking decision.\nThe next action can be small enough to do properly and specific enough to answer a meaningful question.\nUnahin ang action na sasagot sa concern na may pinakamalaking epekto sa desisyon ninyo. Mas madaling maglaan ng oras kapag alam ninyong anong answer ang iuuwi at anong family decision ang tutulungan nito.\nPara sa Alara, puwedeng isa sa tatlong uri ng follow-up ang piliin muna.\n🧾 COMPUTATION — Kung payment sequence o affordability detail ang may pinakamalaking uncertainty, humingi ng current applicable computation para sa exact model o option. Tukuyin ang phase o amount na gusto ninyong maipaliwanag.\nSa computation review, maitutugma ninyo ang payment phases at dates sa sariling budget, kasama ang estimates at assumptions na kailangan pang linawin. Hindi awtomatikong financing approval o final terms ang isang sample estimate.\n📍 VISIT — Kung may actual route o space concern na hindi nasasagot ng available references, mag-request ng possible viewing arrangement. Ibigay ang priority concern at preferred schedule para ma-check ang current scope at availability ng visit.\nSa visit, may actual observations kayong maikukuwento sa pamilya tungkol sa accessible na scope, kasama ang details na kailangan ng follow-up. Hindi dapat ipagpalagay na accessible o operational na ang lahat ng planned project features.\n📋 UPDATE — Kung luma o hindi specific ang hawak ninyong reference, hingin ang current model, unit status, inclusion, o project information na kailangan. Sabihin kung anong decision ang nakadepende sa clarification.\nSa update, maihihiwalay ninyo ang current details sa lumang reference na pinanggalingan ng plano. Kung may hindi pa confirmed, kailangan ninyong makita iyon sa notes bago ituring na settled ang concern.\nYou can choose the follow-up that matches the question, then review what the answer changes for your household.\nKung sapat na ang sagot, puwede ninyong pag-usapan ang appropriate next stage. Kung may concern pa, mas specific na ang kasunod na inquiry.\nAt kung hindi tugma sa plano ninyo ang current details, may basehan kayong kilalanin iyon nang maayos.\nWalang kailangang piliting sagot para masabing may progress. Ang gusto ninyo ay makapili nang naiintindihan ang implications para sa mga taong titira at makikibahagi sa plano.\nPagbalik sa tanong na “ano ang gagawin natin?”, may practical na kayong sagot.\nIsang follow-up, isang malinaw na pakay, at sapat na pagkakataon para timbangin ang sagot bilang pamilya.", "I-reply ang COMPUTATION, VISIT, o UPDATE at ang Alara model na pinag-aaralan ninyo."]
  ]
};

function ne_alaraWelcomeTemplate_(name) {
  return {
    subject: NE_ALARA_SUBJECT,
    greeting: 'Hi ' + (String(name || '').trim() || 'there') + '!',
    isAlara: true,
    body: "<p><strong>Salamat sa pag-inquire tungkol sa Alara Village! 🌿</strong></p>" +
      "<p><strong>🏡 PAANO KUNG MAY PUWESTO RIN ANG PAHINGA SA BUSY NINYONG BAHAY?</strong></p>" +
      "<p>Patulog na ang bunso nang ilabas mo ang plantsa.</p>" +
      "<p>May uniform na kailangang maihanda para bukas. Yung kasama mo, nagliligpit pa ng laundry habang may kapamilyang sinusubukang magpahinga malapit sa ginagawa ninyo.</p>" +
      "<p>“Dito na lang muna ako,” sabi mo, hinahanap ang puwestong hindi makakaistorbo.</p>" +
      "<p>Nagkasya naman. Pero kailangan munang may ilipat, may maghintay, at may humina ang boses para matapos ang ordinaryong gawain.</p>" +
      "<p>Walang may gustong makaabala. May kailangan lang gawin ang bawat isa.</p>" +
      "<p>Mahal mo ang mga taong kasama mo at ang mga alaalang nabuo sa bahay. Kaya minsan, mahirap amining may mga araw na hindi na sapat ang dating arrangement.</p>" +
      "<p>Hindi naman ibig sabihin na gusto mo agad ng napakalaking pagbabago. Baka ang hinahanap mo ay mas maayos na paghihiwalay ng gawain, mas madaling paglalagyan ng gamit, o pagkakataong makapagpahinga ang isa habang may kumikilos pa. 💚</p>" +
      "<p>A home search often begins with a moment like that: a familiar routine that makes you wonder what could work better.</p>" +
      "<p>Puwede nating simulan ang pag-uusap tungkol sa Alara sa mismong sitwasyong iyon.</p>" +
      "<p>Alara Village is a pre-launch residential community within IMSO Township, Brgy. Malagasang II, City of Imus, Cavite. Sa project information, may apat na home models na puwedeng pag-aralan: Veta, Zila, Raya, at Yana.</p>" +
      "<p>Hindi kailangang may napili ka nang model para malaman kung anong tanong ang mahalaga sa pamilya ninyo.</p>" +
      "<p><strong>📐 Magsimula sa sabayang gawain.</strong></p>" +
      "<p>Sa available model plans, puwede nating tingnan ang proposed arrangement ng sariling gamit at activities. Makakatulong iyon para matukoy kung saan kailangan ng measurements o clarification bago sabihing workable ang setup.</p>" +
      "<p><strong>🌿 Isama ang buhay sa paligid ng bahay.</strong></p>" +
      "<p>May planned Forest Park, Midparks, children's play area, clubhouse, at pool sa project information. Puwede nating alamin ang current status at applicable access details. Planned features are possibilities to understand; kailangan pa ng confirmation bago isama sa regular na routine.</p>" +
      "<p><strong>🧾 Bigyan ng malinaw na basehan ang paghahanda.</strong></p>" +
      "<p>Kung budget o timing ang concern, puwedeng hingin ang current applicable computation at relevant project updates. Mas madaling mag-usap bilang pamilya kapag pareho ninyong alam kung ano ang confirmed at ano ang kailangan pang i-check.</p>" +
      "<p>You can start with one concern and build a clearer picture from there. May puwang para sa tanong mo kahit hindi pa kumpleto ang plano.</p>" +
      "<p>Sa mga susunod naming email, babalikan natin ang mga maliliit na eksena sa bahay na may malaking sinasabi tungkol sa pangangailangan ninyo. Mula roon, mas magiging specific ang pagtingin sa layouts, location, at paghahanda.</p>" +
      "<p><strong>💬 Anong dalawang gawain sa bahay ninyo ang pinakamahirap pagsabayin ngayon?</strong></p>"
  };
}

function ne_getAlaraTemplate_(stage, index, name) {
  var row = (NE_ALARA_LIBRARY[stage] || [])[index];
  if (!row) throw new Error('Invalid Alara nurture template.');
  return {
    stage: stage,
    templateNumber: index + 1,
    subject: row[0],
    greeting: 'Hi ' + (String(name || '').trim() || 'there') + '!',
    isAlara: true,
    body: '<p><strong>' + ne_escapeHtml_(row[1]) + '</strong></p>' +
      row[2].split('\n').map(function (paragraph) {
        return '<p>' + ne_escapeHtml_(paragraph) + '</p>';
      }).join('') +
      '<p><strong>💬 ' + ne_escapeHtml_(row[3]) + '</strong></p>'
  };
}

function ne_buildAlaraHtml_(template) {
  var isNurture = /^(cold|warm|hot)$/.test(String(template.stage || '').toLowerCase());
  return ne_encodeNonAsciiHtml_(
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + ne_escapeHtml_(template.subject) + '</title></head>' +
    '<body style="margin:0;background:#eeefe8;font-family:Jost,Arial,sans-serif;color:#26372b;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fffdf7;border:1px solid #d9decf;">' +
    (isNurture
      ? '<tr><td align="center" bgcolor="#22372b" style="padding:8px 16px 20px;color:#f5f1e8;text-align:center;">' +
        '<img src="https://i.imgur.com/aLLztx4.png" width="112" alt="Alara Village logo" style="display:block;width:112px;max-width:100%;height:auto;margin:0 auto;border:0;">' +
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.2;font-weight:700;">ALARA VILLAGE</div>' +
        '<div style="padding-top:3px;font-family:\'Brush Script MT\',\'Segoe Script\',\'URW Chancery L\',cursive;font-size:26px;line-height:1.25;font-style:italic;">The Warmth of a True Filipino Home</div></td></tr>'
      : '<tr><td align="center" bgcolor="#22372b" style="padding:28px 16px;color:#f5f1e8;">' +
        '<img src="' + NE_ALARA_LOGO_URL + '" width="48" alt="" style="display:block;height:auto;margin:0 auto 12px;border:0;">' +
        '<div style="font-family:Jost,Arial,sans-serif;font-size:17px;letter-spacing:4px;font-weight:600;">ALARA VILLAGE</div>' +
        '<div style="padding-top:10px;font-family:\'Cormorant Garamond\',Georgia,serif;font-size:21px;">The Warmth of a True Filipino Home</div></td></tr>') +
    '<tr><td style="padding:26px 30px 14px;font-size:15px;line-height:1.7;">' +
    '<p style="margin:0 0 16px;"><strong>' + ne_escapeHtml_(template.greeting) + '</strong></p>' + template.body +
    '<p' + (isNurture ? ' align="center"' : '') + ' style="padding-top:8px;' + (isNurture ? 'text-align:center;' : '') + '"><a href="' + NE_ALARA_SITE_URL + '" style="display:inline-block;padding:10px 16px;background:#314c3a;color:#fffdf7;text-decoration:none;">Explore Alara Village</a></p>' +
    '<p style="padding-top:14px;border-top:1px solid #d9decf;"><strong>' + NE_ALARA_TEAM + '</strong><br>IMSO Township · Brgy. Malagasang II, City of Imus, Cavite</p>' +
    '</td></tr><tr><td align="center" style="background:#e7ebdf;padding:14px 20px;font-size:11px;line-height:1.5;">' +
    'Natanggap mo ito kaugnay ng inquiry mo tungkol sa Alara Village. Reply STOP kung ayaw mo nang makatanggap ng follow-up emails.' +
    '</td></tr></table></td></tr></table></body></html>');
}

function ne_alaraPlain_(template) {
  return ne_htmlToText_(template.greeting + '\n\n' + template.body + '\n\n' + NE_ALARA_TEAM +
    '\n' + NE_ALARA_SITE_URL + '\n\nReply STOP kung ayaw mo nang makatanggap ng follow-up emails.');
}


function ne_sendAlaraTest_(template, label) {
  if (NE_TEST_MODE !== true) throw new Error('Test mode is disabled. No email was sent.');
  ne_sendUtf8Email_(NE_TEST_EMAIL, '[TEST - ' + label + '] ' + template.subject,
    ne_alaraPlain_(template), { name: NE_ALARA_TEAM, htmlBody: ne_buildAlaraHtml_(template) });
  return 'Test sent to ' + NE_TEST_EMAIL + ': ' + label;
}

function ne_testAlaraWelcome() { return ne_sendAlaraTest_(ne_alaraWelcomeTemplate_('Test Client'), 'ALARA WELCOME'); }
function ne_testAlaraCold1() { return ne_sendAlaraTest_(ne_getAlaraTemplate_('cold', 0, 'Test Client'), 'ALARA COLD 1'); }
function ne_testAlaraWarm1() { return ne_sendAlaraTest_(ne_getAlaraTemplate_('warm', 0, 'Test Client'), 'ALARA WARM 1'); }
function ne_testAlaraHot1() { return ne_sendAlaraTest_(ne_getAlaraTemplate_('hot', 0, 'Test Client'), 'ALARA HOT 1'); }



// Amenities-focused Hot content used in Warm positions 6–10.
var NE_HOT_AMENITY_NURTURE_ = {
  "savia": [
    [
      "🪣 “Bukas na lang ulit, Ma?”",
      "MAY MGA LARONG BITIN KAHIT TAPOS NA ANG ARAW.",
      "Tatlong beses nang inayos ni bunso ang tore sa may bintana. Nang kailangan nang ilatag ang hapunan, isa-isa niyang ibinalik sa supot ang mga takip na ginamit niyang pader. “Bukas na lang ulit, Ma?” Akala mo nagtatanong siya. Nagpapaalam na pala siya sa laro.",
      "Tuwing nangangako kang magpa-park kayo, may kailangang tapusin muna. Kapag natuloy, halos kakarating pa lang ninyo, nakatingin ka na sa oras. That’s when you realize how much of his playtime gets spent waiting for the grown-ups to be ready.",
      "Habang ibinabalik niya ang mga piraso sa supot, naisip mo kung gaano kasarap sanang may hapon na makakapaghintay ang hapunan ng ilang minuto. Nasa plano ng Savia Parkway ang Sandbox & Playground Park. Doon mo puwedeng ilarawan ang sarili mong nakaupo sa tabi niya, hinihintay na siya mismo ang magsabing tapos na ang kastilyo. 💚",
      "💬 ANO KAYA ANG ITSURA NG HAPONG SIYA ANG MAGSASABING TAPOS NA ANG LARO?",
      "Reply ka lang kung gusto mong silipin ang nakaplanong play area. Pag-usapan natin kung paano magkakaroon ng mas maraming ganitong hapon si bunso."
    ],
    [
      "🌿 Biyernes na. Bakit parang dala mo pa rin ang buong linggo?",
      "KAHIT TAPOS NA ANG SHIFT, MAY INGAY PA RIN SA ULO MO.",
      "Pag-uwi mo, inabot ni bunso ang drawing niya. “Mamaya, anak,” sabi mo habang binabasa ang huling work message. Nang maibaba mo na ang phone, nakatulog na siya sa sofa, hawak pa rin ang papel.",
      "Sa Sabado, sabi ng kasama mo, “Magpahinga ka muna.” Natawa ka kasi kahit nakaupo ka na, binibilang mo pa rin ang labada at kailangang bilhin. Na-miss mo yung dating maikling lakad mo bago pa humabol ang mga gawain. A few quiet minutes would give you time to settle before you sit down with the family again.",
      "Naalala mo yung maikling lakad na nakakapagpababa ng balikat mo pagkatapos ng trabaho. Kasama sa plano ng Savia Parkway ang Wellness & Yoga Park. Isipin ang isang umagang may oras kang mag-stretch, uminom ng tubig, at umuwi nang handang makinig sa buong kuwento sa likod ng drawing. 🍃",
      "💬 PAANO KUNG MAY SANDALI KA MUNANG PARA SA SARILI MO?",
      "Gusto mong makita kung saan nakaplano ang Wellness & Yoga Park? Reply ka lang at tingnan natin kung babagay sa umagang gusto mong mabawi."
    ],
    [
      "🧺 Nakabalot na ang merienda. Bakit sa bahay na naman kinain?",
      "MINSAN ISANG ORAS LANG ANG SABAY-SABAY NA LIBRE.",
      "May pandesal na si Lola at nakahanda na ang banig. “Basta makaalis ako bago practice,” paalala ni Ate. Nang tingnan ang biyahe, baka kalahati ng oras ay maubos sa daan. Binuksan ninyo ang baon sa mesa, tapos isa-isa na ring tumayo ang lahat.",
      "Hindi naman espesyal ang pagkain. Ang na-miss mo ay yung oras na may nakikinig pa sa kuwento ni Lola pagkatapos maubos ang tinapay. You can picture a family afternoon where the outing itself takes less planning than the food.",
      "Habang itinitiklop ni Lola ang banig, naisip mong baka simpleng merienda lang talaga ang kailangan para makumpleto kayo. Nasa plano ng Savia Parkway ang Great Lawn. Kung puwedeng mag-picnic doon, imagine ninyong nakaupo pa rin si Ate sa tabi ni Lola, may oras pang marinig ang dulo ng kuwento bago mag-practice. 🧺",
      "💬 SANA SA SUSUNOD, MAY ORAS PANG UBUSIN ANG KUWENTO NI LOLA.",
      "Kung ganitong family afternoon ang hinahanap ninyo, reply ka lang. Silipin natin ang nakaplanong Great Lawn at pag-usapan kung puwedeng ganito ang ilang Sabado ninyo."
    ],
    [
      "🏓 May paddle na siya. Sino ang unang makakalaro niya?",
      "MINSAN MAS MADALING BUMATI KAPAG MAY LARONG PINAGSASALUHAN.",
      "“Panoorin mo ’to,” sabi ng kasama mo, sabay-abot ng phone na may clip ng pickleball. Ilang linggo na niyang gustong sumubok. Kapag nag-aaya naman siya sa group chat, may pasok ang isa at may hatid ang kabila. Nakatabi pa rin sa aparador ang paddle.",
      "Naalala mo yung unang buwan ninyo sa kasalukuyang lugar. Kilala mo sa mukha ang mga kapitbahay, pero hirap kang humanap ng pagkakataong makipagkuwentuhan. For someone new to a neighborhood, a friendly game is an easy way to start a conversation.",
      "Habang inuulit niya ang clip, naisip mo kung gaano kadaling makipagkilala kapag may dahilan kayong magtawanan. Kasama sa Savia Parkway plan ang pickleball court. Kung babagay ang laro sa weekends ninyo, baka yung unang sablay na serve pa ang maging simula ng kuwentuhan ninyo ng kapitbahay. 🏓",
      "💬 SINO KAYA ANG MAKAKATAWANAN NINYO SA UNANG SABLAY NA SERVE?",
      "Kung excited na kayong mailabas yung paddle, reply ka lang. Tingnan natin kung saan nakaplano ang court at kung paano ninyo gustong makilala ang community."
    ],
    [
      "🐾 “Ako naman hahawak kay Bantay, Ma.”",
      "MAY MALILIIT NA ROUTINE NA GUSTO MONG DALHIN SA SUSUNOD NINYONG BAHAY.",
      "Pagkarinig ng leash, nauna pa si Bantay sa pintuan. Gustong humawak ni bunso, pero pagdating ninyo sa kanto, pinaabot mo ulit sa iyo dahil kailangang sumingit sa pagitan ng mga nakaparadang kotse. Sandali lang kayo sa labas. “Bukas ulit?” tanong niya habang nagtatanggal ng sapatos.",
      "Sa pag-uwi ninyo, doon pa niya sinimulang ikuwento ang nangyari sa school. Napaisip ka kung gaano kabilis siyang lumalaki at kung gaano kadalas sa lakad lang kayo nagkakaroon ng oras na walang ibang kausap. That little outing already means something to both of you.",
      "Sa mga susunod na taon, baka anak mo na ang humawak ng leash habang ikaw ang nakikinig. Nasa Savia Parkway project plan ang Children’s Park & Dog Park. Puwede nating tingnan kung saan ito at kung ano ang pinapayagan para sa mga alaga, para makita ninyo kung bagay ito sa lakad na gusto ninyong ipagpatuloy. 🐾",
      "💬 PAANO KUNG MAY ORAS PANG IKUWENTO ANG BUONG SCHOOL DAY?",
      "Kung gusto mong makita kung saan posibleng maglakad kayong tatlo, reply ka lang. Isama natin si Bantay sa pag-imagine ng araw-araw ninyo sa Savia Parkway."
    ]
  ],
  "alara": [
    [
      "🛝 “Dito na lang ba lagi ang laro natin?”",
      "MAHIRAP MAGHANAP NG PUWESTO KAPAG SABAY ANG LARO AT GAWAING-BAHAY.",
      "Nilikuan ni bunso ang timba ng labada na parang cone sa obstacle course. Nang kumalat ang tubig, pareho kayong napahinto. “Sa labas na lang ako?” tanong niya. May isasampay ka pa, at kailangan pa ninyong bumiyahe papunta sa playground na nakasanayan niya.",
      "Nang magpatugtog ka habang nagsasampay, tahimik na siya sa sofa. Doon mo napansing ilang beses mo nang nasabing tumigil siya ngayong araw, kahit gusto mo rin siyang makitang masaya at pagod sa kakalaro. A quick trip outside would give both of you a break from negotiating over the same few steps of floor space.",
      "Noong tahimik na siya sa sofa, naisip mong may hapon sanang matutuloy ang laro kahit may tupiin ka pa. May children’s play area sa plano ng Alara Village. Imagine na may mapupuntahan kayong dalawa para makatakbo siya at makapanood ka muna ng isa pang ikot bago ninyo balikan ang labada. 🛝",
      "💬 ANONG SAYA KAYA KUNG MAY PUWESTO SIYANG TAPUSIN ANG LARO?",
      "Kung gusto mong silipin ang play area na nakaplano, message mo ako. Pag-usapan natin kung anong klaseng hapon ang gusto mong magkaroon si bunso."
    ],
    [
      "🏊 Tatlong Linggo nang nakahanda ang goggles",
      "MAY GUSTO SIYANG ITURO BAGO PA MAWALA ANG TAPANG NG KAPATID NIYA.",
      "“Ako ang magtuturo sa kanya,” sabi ni Ate habang inilalagay ang goggles sa bag. Kakauwi lang ni Papa mula sa Saturday shift. Nang mapag-usapan kung gaano kahaba ang biyahe, ang sagot niya, “Next Sunday na lang siguro.” Tumango si Ate at iniwan yung bag sa may pinto.",
      "Yung bunso, takot pang ilubog ang mukha sa tubig. Si Ate lang ang pinapayagan niyang humawak sa kamay niya. Doon mo naintindihan kung bakit nakahanda lagi ang goggles. She’s looking forward to being the one her little brother trusts in the water.",
      "Doon mo naisip na ang hinihintay ni Ate ay yung sandaling sasabihin ng kapatid niya, “Bitawan mo na, kaya ko na.” May pool na nakaplano sa Alara Village. Habang tinitingnan ninyo ang plano, puwedeng isipin kung babagay sa weekend ninyo ang oras para matuto siya nang dahan-dahan, may pamilyar na kamay sa tabi niya. 💙",
      "💬 GUSTO NINYONG MAISIP ANG UNANG LANGOY NA MAGKASAMA SILA?",
      "Reply ka lang kung gusto ninyong silipin ang planned pool. Pag-usapan natin kung paano babagay ang ganitong Sunday sa pamilya ninyo."
    ],
    [
      "🍃 “Kumusta ang araw mo?” Nasagot mo ba bago matulog?",
      "ANG USAPANG HINIHINTAY MO, NAPUPUTOL SA PAGHAHANDA PARA BUKAS.",
      "Tinanong ka ng kasama mo pag-uwi. Sasagot ka na sana, pero tumunog ang rice cooker at may biglang naalalang baon si bunso. Nang makaupo kayong dalawa, ang napag-usapan na lang ay kung sino ang susundo kinabukasan.",
      "Dati, kahit simpleng ikot sa labas, nakakapagkuwento pa kayo. Ngayon, napapansin mong ipinagpapaliban mo pati yung maliliit na balitang gusto mo sanang sabihin. Sometimes the best part of a walk is having enough time to finish a thought.",
      "Minsan sapat na yung isang ikot na walang kailangang asikasuhin. Nasa plano ng Alara Village ang Forest Park. Habang tinitingnan ninyo kung saan ito mula sa bahay, isipin kung may lugar sa routine para sa lakad na makakapagsabi ka rin, sa wakas, kung kumusta talaga ang araw mo. 🌿",
      "💬 GUSTO NINYONG MAKAHANAP NG ORAS PARA SA GANITONG LAKAD?",
      "Kung nami-miss ninyo yung simpleng kuwentuhan sa labas, reply ka lang. Sabay nating silipin kung saan nakaplano ang Forest Park."
    ],
    [
      "🤝 “May makakausap kaya ako roon?”",
      "MAY IIWAN DING MGA NAKASANAYANG MUKHA SI LOLA.",
      "Habang tinutupi ninyo ang mga damit, ikinuwento ni Lola kung paano siya napapatagal sa pagbili ng pandesal. May nakakausap daw siya sa pila tungkol sa mga apo. Nang mabanggit ang paglipat, natahimik siya sandali. “May makakausap kaya ako roon?”",
      "Alam mo na kung saan sa bagong bahay puwedeng ilagay ang paborito niyang silya. Ngayon mo pa lang naisip kung gaano kahalaga sa kanya ang may pagkakataong makakilala ng tao nang kusa. Familiar faces can make a new address feel like home.",
      "Habang nakikinig kay Lola, naisip mong gusto mo ring makitang may bumabati sa kanya sa isang bagong lugar. May clubhouse sa plano ng Alara Village. Habang tinitingnan ninyo ito, puwede ninyong pag-usapan kung anong mga pagtitipon ang gusto niyang salihan at kung ano ang alam na tungkol sa magiging gamit ng clubhouse. 🤝",
      "💬 GUSTO MO RING MAKITA KUNG SAAN PUWEDENG MAGSIMULA ANG BAGONG KUWENTUHAN NI LOLA?",
      "Message mo ako kung gusto ninyong silipin ang nakaplanong clubhouse kasama si Lola. Mas masaya kung maririnig din natin kung ano ang inaabangan niya sa bagong community."
    ],
    [
      "🌱 “Tara, ikot tayo bago ako mag-aral.”",
      "HABANG LUMALAKI SILA, NAGBABAGO ANG DAHILAN NG SABAY NINYONG PAGLABAS.",
      "Noon, ikaw ang nagpapaalala na magsuot siya ng sapatos. Ngayon, nasa pinto na siya habang hawak yung tubig na lagi mong naiiwan. “Tara, ikot tayo bago ako mag-aral,” sabi niya. Sa lakad na iyon niya unang naikuwento kung bakit tahimik siya pag-uwi galing school.",
      "May gabing kanya-kanya na kayong nakatingin sa screen bago pa makapag-usap. Kaya napansin mo kung gaano kasimple ang hiling niya. A walk gives him a chance to talk in his own time, and gives you a reason to be there when he’s ready.",
      "Sa susunod na mga taon, baka iba na ang ikukuwento niya, pero puwede pa ring sa lakad ninyo siya unang magsabi. Kasama sa plano ng Alara Village ang Midparks. Tingnan ninyo kung nasaan ang mga pocket park at isipin kung may lugar doon para sa simpleng ikot na gusto ninyong ituloy habang lumalaki siya. 💚",
      "💬 SA BAGONG COMMUNITY, SAAN KAYA MAGPAPATULOY ANG LAKAD NINYONG DALAWA?",
      "Kung gusto mong dalhin ang routine na ito sa susunod ninyong bahay, reply ka lang. Silipin natin sa mapa kung saan nakaplano ang Midparks."
    ]
  ]
};
function ne_getAmenityNurtureTemplate_(project, index, clientName) {
  var row = NE_HOT_AMENITY_NURTURE_[project][index];
  var paragraphs = row.slice(1).map(function (paragraph, i) {
    var escaped = ne_escapeHtml_(paragraph);
    return i === 0 || i === row.length - 3 ? '<strong>' + escaped + '</strong>' : escaped;
  });
  var template = ne_sv_(row[0], 'Amenities and family lifestyle', paragraphs);
  template.stage = 'hot';
  template.templateNumber = index + 6;
  template.greeting = 'Hi ' + (String(clientName || '').trim() || 'there') + '!';
  template.isSavia = project === 'savia';
  template.isAlara = project === 'alara';
  return template;
}

// The existing buyer follow-up steps select these versions for eligible sends.
var NE_HOT_AMENITY_FOLLOWUPS_ = {
  "Savia Parkway": [
    [
      "🛝 Tapos na ang homework. Saan aabot ang kalahating oras?",
      "MAY GUSTO SIYANG GAWIN BAGO SUNDUIIN SI ATE.",
      "“Thirty minutes pa, Ma. Kaya pa ’yan,” sabi ni bunso habang nagsusuot ng tsinelas. Pagtingin mo sa oras, sakto lang iyon para makapunta sa playground at bumalik. Mauuna na namang matapos ang biyahe kaysa sa laro.",
      "Nang ialok mong maglaro na lang siya sa phone, sabi niya, “Gusto ko sana kasama ka.” Doon mo naisip kung bakit gusto mo ring makahanap ng puwedeng puntahan kahit sandali lang kayong libre. A short play break can be the part of the day you both look forward to. 💚",
      "Yung kalahating oras na iyon, sapat na sana para makalaro kayong dalawa kung hindi mauubos sa biyahe. Kasama sa plano ng Savia Parkway ang Sandbox & Playground Park. Imagine ninyong may oras pa siyang gumawa ng isa pang kastilyo kasama ka bago ninyo sunduin si Ate. 💚",
      "💬 GUSTO NINYONG SILIPIN KUNG SAAN PUWEDENG MAGSIMULA ANG GANITONG HAPON?",
      "Kung gusto mong malaman kung saan nakaplano ang playground, reply ka lang. Balikan natin yung hapon na gusto ninyong masulit."
    ],
    [
      "🌿 Sa isang viewing, may oras ba para sa gusto ninyong pahinga?",
      "MAY TANONG TUNGKOL SA LABAS NA MADALING MAKALIMUTAN.",
      "Nasa mesa ang notes ninyo tungkol sa bahay nang mapansin ng kasama mo ang sukat ng cabinet. “Mukhang kasya,” sabi niya. Tumingin siya sa bintana bago nagtanong, “Saan kaya ako puwedeng lumabas nang tahimik sa umaga?” Kumpleto ang sukat na naisulat ninyo. Ngayon ninyong dalawa pa lang napag-usapan kung anong lugar sa labas ang gusto ninyong makita.",
      "Dati, sabay kayong naglalakad bago mag-almusal. Ngayon, kailangang pag-usapan kung may oras para bumiyahe muna. A site visit can help you picture where that old routine might fit again. 🍃",
      "Mahalaga rin pala kung saan kayo puwedeng huminga sa labas ng bahay. Kasama sa plano ng Savia Parkway ang Wellness & Yoga Park. Isipin mo ang isang Sabadong may oras kang mag-stretch bago mag-almusal, tapos makakaupo kayong dalawa nang walang hinahabol. 🍃",
      "💬 GUSTO MONG MAKILALA ANG PARTE NG SAVIA NA BABAGAY SA TAHIMIK MONG UMAGA?",
      "Kung nami-miss mo yung tahimik na umaga ninyong dalawa, reply ka at ikukuwento ko kung ano ang nakaplano para sa park."
    ]
  ],
  "Alara Village": [
    [
      "🌳 Nakasapatos na si Lolo. Bakit naiwan siya sa bahay?",
      "GUSTO RIN NIYANG MAKASAMA, BASTA KAYA NIYA ANG LAKAD.",
      "Nasa may pinto na si Lolo nang marinig niyang malayo ang lalakarin mula sa paradahan. “Sige, magkuwento na lang kayo pagbalik,” sabi niya habang hinuhubad ang sapatos. Pag-uwi ninyo, siya pa ang unang nagtanong kung nag-enjoy ang mga bata.",
      "Naalala mong si Lolo ang nagturo sa kanilang mamulot ng tuyong dahon para sa school project. Sayang kung hanggang kuwento na lang ang kaya niyang salihan. The route matters when you want the whole family to come along. 💚",
      "Habang nakikinig sa mga bata, naalala mo kung paano pumili si Lolo ng dahon na pang-school project. Kasama sa plano ng Alara Village ang Forest Park. Puwede ninyong tingnan kung nasaan ito at isipin ang lakad na may oras tumigil kapag may ipapakita siya. Ang haba at ayos ng daan ang magandang suriin bago ninyo sabihing bagay sa kanya. 💚",
      "💬 SA SUSUNOD NA LAKAD, SANA MAY MAKUWENTO RIN SI LOLO.",
      "Kung gusto mong malaman kung saan nakaplano ang Forest Park, reply ka lang. Tingnan natin kung anong klaseng lakad ang puwedeng magustuhan ni Lolo."
    ],
    [
      "🎈 “Sana hindi pa umuwi ang mga pinsan ko.”",
      "SA SUSUNOD NA SALU-SALO, SANA MAY ORAS PANG MAGSAMA-SAMA.",
      "Habang gumuguhit ng imbitasyon si Ate, tinanong niya kung puwedeng magtagal ang mga pinsan niya sa birthday. Noong nakaraan, pinagpalit-palitan ng mga bisita ang upuan. Pagkatapos ng cake, may nagligpit na agad para makadaan ang mga tao sa sala.",
      "Naisip mong yung paborito niyang parte ay yung kuwentuhan pagkatapos kumain. Iyon yung panahong nagkakapalagayan ang mga batang bihira magkita. A gathering feels different when nobody has to rush the good part. 🎈",
      "Baka kaya gustong magtagal ni Ate ay dahil doon pa lang nagsisimulang magkuwentuhan ang mga pinsan. May clubhouse na nakaplano sa Alara Village. Kung babagay ang magiging gamit nito sa mga salu-salo, madaling maisip ang kaarawang may oras pa para sa isa pang laro pagkatapos ng cake. 🎈",
      "💬 PAANO KAYA KUNG MAY ISA PANG LARO BAGO MAG-UWIAN?",
      "Kung may salu-salong naiisip ka habang binabasa ito, reply ka. Ikukuwento ko kung anong klaseng pagtitipon ang nakalaan sa plano ng clubhouse."
    ]
  ],
  "Lancaster New City": [
    [
      "🏊 Naibalik na naman sa drawer ang tuwalya",
      "HANDANG-HANDA NA SIYA NOONG BIYERNES PA LANG.",
      "“Ako na magdadala ng tuwalya,” sabi ni bunso bago matulog. Kinaumagahan, may bibilhin para sa school, may susunduin, at dumami ang kailangang daanan. Nang sabihin mong baka sa susunod na Sabado na ang swimming, tahimik niyang ibinalik ang tuwalya sa drawer.",
      "Sa hapunan, tinanong ka niya kung puwede bang siya ang pumili ng gagawin ninyo sa susunod na weekend. Doon mo naisip kung gaano kadalas natatabunan ng errands ang bagay na sabik niyang gawin kasama ka. It helps when a family outing can fit into the day you already have. 💙",
      "Yung tuwalyang binalik sa drawer ang magandang paalala kung bakit gusto ninyong malaman kung madaling isama ang swimming sa Sabado. May outdoor pool ang Leighton Hall Clubhouse sa Lancaster New City. Alamin muna kung anong oras at access ang puwede para sa inyo. Saka ninyo maiisip kung may lakad na aantayin niya kahit may errands pa. 💙",
      "💬 GUSTO NINYONG MAISAMA ANG LEIGHTON HALL SA PAGKILALA SA LANCASTER?",
      "Kung gusto ninyong malaman kung puwedeng maisingit ang Leighton Hall pool sa isang ordinaryong Sabado, reply ka at balikan natin kung paano ang pagbisita roon."
    ],
    [
      "🍽️ “Kain muna tayo?” Sabi mo, next time ulit.",
      "MINSAN KASAMA NA NINYO ANG ISA’T ISA, KULANG LANG ANG ORAS PARA UMUPO.",
      "Pagkatapos mamili, itinuro ni Ate ang kainan sa tabi. “Dito kaya?” Nakaabang na sana ang kapatid niya sa sagot, pero may isa pa kayong kailangang daanan. Pag-uwi, kanya-kanya kayong nag-init ng pagkain habang inililigpit ang mga pinamili.",
      "Napansin mong gusto pala niyang ikuwento ang tungkol sa bagong kaibigan niya. Sa sasakyan, laging may sumasabat na direksiyon o paalala. A meal together gives her a chance to tell the whole story. ❤️",
      "Baka may paraan para matuloy ang lunch habang magkakasama pa kayong lahat. May mga tindahan at kainan sa The Square sa Lancaster New City. Habang iniisip ang mga regular ninyong lakad, puwedeng tingnan kung may araw na maisasabay ang pagbili at makakaupo pa kayo para marinig yung kuwento ni Ate. ❤️",
      "💬 SA SUSUNOD NA LAKAD, SAAN KAYO PUWEDENG MAKAUPONG MAGKAKASAMA?",
      "Kung nami-miss ninyo yung kainan pagkatapos mamili, reply ka. Ikukuwento ko kung saan ang The Square kaugnay ng mga puwede ninyong puntahan."
    ]
  ]
};// Buyer Follow-ups 3–10 in sending order for each project.
var NE_BUYER_FOLLOWUPS_3_TO_10_ = {
  "Savia Parkway": [
    [
      "🧩 “Pwede bang ikaw naman ang kakampi ko?”",
      "MINSAN KASAMA KA NGA, PERO NASA PHONE PA RIN ANG PANSIN MO.",
      "Naglatag si bunso ng cards sa sahig. “Ikaw at ako, team tayo.” Sasagot ka na sana nang may pumasok na work message. Pagtingin mo ulit, nilalaro na niya ang magkabilang kamay na parang dalawang tao.\n\nInilapit niya sa upuan mo ang card na pinakamaganda ang drawing. “Ito sa ’yo, para malakas tayo.” Natapos mo rin ang sagot sa trabaho, pero napansin mong kabisado na niya kung kailan siya dapat maghintay.",
      "Nang maupo ka sa tabi niya, ngumiti siya at sinabing puwede pa kayong humabol. Naalala mong may mga larong masaya kahit walang panalo, basta pareho kayong nakatingin sa iisang bagay. A little change of scene might help you put the phone away.",
      "Baka may saysay yung maikling laro kapag may lugar kayong mapaglalatagan ng cards at hindi kayo parehong napapatingin sa phone. Nasa plano ng Savia Parkway ang courtyard parks. Kung babagay ang lokasyon at magiging paggamit sa hapon ninyo, puwedeng isang round lang muna. Ang mahalaga, pareho kayong present hanggang sa huling card. 🌿",
      "💬 MAY LARO BA KAYONG GUSTONG BALIKAN NA MAGKAKAMPI KAYO?",
      "Gusto mong malaman kung saan puwedeng magkasya ang isa pang round? Reply ka at ipapakita ko kung saan nakaplano ang courtyard parks."
    ],
    [
      "🏓 Ang dami nang steps, pero wala pa ring larong inaabangan",
      "MAS MADALING GUMALAW KAPAG MAY GUSTO KANG BALIKAN.",
      "Nagtakda kayong mag-asawa ng walking goal. Sa pangatlong ikot sa parking lot, natawa siya. “Parang nagbibilang na lang tayo ng guhit.” Pagdating ng Huwebes, pareho ninyong kinalimutan ang reminder.\n\nMay gabi pang nakabihis ka na nang sabihin ng kasama mo, “Bukas na lang? Pareho naman tayong pagod.” Hindi ka na nakipagtalo. Alam mong pareho kayong naghahanap ng dahilan para gustuhing lumabas.",
      "Nang maglaro kayo minsan sa outing, kayo pa ang humingi ng isa pang round. Nakakapagod din pala ang laro, pero iba yung pagod na may kuwentong inuuwi. A regular game might be something you look forward to together.",
      "Baka mas madali ninyong balikan ang exercise kung may larong inaabangan. May pickleball court sa plano ng Savia Parkway. Kung swak sa inyong dalawa ang magiging oras at access, kahit ilang palitan lang ng bola pagkatapos ng trabaho, may dahilan na kayong magyaya ulit kinabukasan. 🏓",
      "💬 PAANO KUNG MAY REMATCH KAYONG INAABANGAN BAWAT LINGGO?",
      "Message mo ako para makita ninyo kung saan nakaplano ang court. Baka mas madaling ma-imagine ang rematch kapag nakita ninyo kung paano ito puwedeng pumasok sa linggo ninyo."
    ],
    [
      "🌱 “May nakita akong ibon, Pa.” Saan kaya ulit?",
      "MAY SABADONG SAPAT NA ANG ISANG BAGONG NAPANSIN.",
      "Naghahanap kayo ng mapupuntahan, pero paubos na ang umaga sa pagpili. Sa labas ng bintana, may itinuro si bunso. Paglapit mo, lumipad na ang ibon. “Sana sabay natin nakita,” sabi niya.\n\n“Anong kulay?” tanong mo. Ipinakita niya kung gaano kalaki gamit ang dalawang kamay, tapos sinubukang gayahin ang tunog. Naubos na ang oras para lumabas, pero sa merienda, iyon pa rin ang gusto niyang ikuwento.",
      "Naalala mo noong bata ka, kahit simpleng pagtingin sa labas may ikinukuwento ka pag-uwi. Baka mas gusto rin niya ng lakad na puwedeng bagalan kaysa isang buong araw na puno ng activities.",
      "Kung ang gusto niya ay may kasamang tumingin, malaking bagay na yung lakad na puwedeng bagalan. Nasa plano ng Savia Parkway ang courtyard parks at mga berdeng espasyo. Habang sinusundan ninyo ang mga ito sa mapa, isipin ang Sabadong siya ang pipili ng liko at ikaw ang may oras huminto kapag may narinig ulit siya. 🐦",
      "💬 PAANO KUNG SIYA ANG PUMILI KUNG SAAN KAYO HIHINTO?",
      "Gusto ninyong subukan sundan ang lakad na si bunso ang guide? Message mo ako para masundan natin ito sa mapa ng Savia."
    ],
    [
      "🤝 Kabisado mo ang mukha niya. Bakit hindi pa kayo nakakapag-usap?",
      "MINSAN MAY KAILANGAN LANG MAGPAKILALA NANG MAAYOS.",
      "Tuwing umaga, kasabay mo sa labas si Ate na may dalang ecobag. Lagi kayong nagtatanguan. Minsan nahulog ang dala niya at sabay kayong yumuko para pulutin. Doon mo pa nalaman ang pangalan niya.\n\n“Pareho pala tayong maagang namimili,” sabi niya habang ibinabalik sa bag ang mga dalang gulay. Napangiti ka dahil iyon ang unang buong usapan ninyo kahit ilang buwan na kayong nagkakasalubong.",
      "Napaisip ka kung ilang kilala sa mukha ang puwedeng maging kakuwentuhan kung may pagkakataon lang na huminto. You don’t need a big social calendar to start feeling at home.",
      "Naisip mong minsan sapat na yung may dahilan kayong huminto at makipagkuwentuhan. Kasama sa plano ng Savia Parkway ang Community Hall para sa mga pagtitipon. Kung may activity na bagay sa inyo kapag available na ang hall, baka magsimula ang pagkakakilala sa simpleng pag-abot ng meryenda. 🤝",
      "💬 ANONG KLASE NG PAGTITIPON ANG MADALI MONG SALIHAN?",
      "Kung gusto ninyong makita kung anong lugar ang ilalaan para sa mga pagtitipon, message mo ako para ma-explore ninyo ang plano ng Community Hall."
    ],
    [
      "🎂 “Kumpleto sana tayo sa picture, ’no?”",
      "ANG PABORITONG LITRATO NI LOLA AY YUNG KUMPLETO KAYO.",
      "Sa anibersaryo nina Lolo at Lola, may nag-abot ng plato habang may nag-usog ng electric fan para magkasya ang tripod. Sa litrato, wala si Tito dahil siya pala ang humawak ng camera.\n\nBinalikan ninyo ang ibang kuha. Sa isa, nakatalikod si Ate dahil may inaabot nang plato. Sa isa naman, kulang ang mga upuan kaya nakasandal si Lolo sa gilid. Nakakatawa noong una, hanggang sabihin ni Lola kung sino ang hinahanap niya sa picture.",
      "Sabi ni Lola, “Sa susunod, kasama dapat siya.” Doon mo naisip na ang gusto lang niya ay isang litrato na walang kailangang mawala para magkasya ang lahat. The room matters because of the people you want in it.",
      "Yung litrato ni Lola ang magandang tandaan habang tumitingin kayo ng mga lugar para magsama-sama. Nasa plano ng Savia Parkway ang Community Hall. Kung babagay ang laki at magiging patakaran, isipin ang anibersaryong may oras pang magpalitan ng litrato at walang kailangang magmadaling magligpit. 🎂",
      "💬 KUNG KUMPLETO KAYO, SINO ANG UNANG MAGPAPA-PICTURE KAY LOLA?",
      "Kung may family gathering kayong gustong gawing reference, reply ka para maisama natin ang nakaplanong Community Hall sa mga titingnan sa site viewing."
    ],
    [
      "🐕 Siya gusto ng takbo. Ikaw gusto ng sandaling upo.",
      "PAREHO KAYONG GUSTONG LUMABAS, MAGKAIBA LANG ANG PACE.",
      "Hawak pa lang ng kapatid mo ang laruan ni Pochi, umiikot na siya sa may pinto. Sumama ka sana, pero pagkatapos ng maghapong nakatayo, ang gusto mo ay makaupo muna. Nagtalo pa kayo kung sino ang lalabas.\n\nPag-uwi, kumandong si Pochi na parang hindi nanggaling sa takbuhan. “Sana nakita mo nung una niyang hinabol yung laruan,” sabi ng kapatid mo. Doon mo napansing ang gusto mo rin palang makasama ay yung simpleng saya nila sa labas.",
      "Nang magbalikan sila, may baon na silang nakakatawang kuwento. Napaisip ka kung mas madalas kang sasama kung puwede kang magpahinga habang may ginagawa sila. A shared outing can work even when everyone brings a different amount of energy.",
      "Baka kaya kayong pagsamahin ng isang lakad kung may magagawa si Pochi at may sandaling makakahinga ka rin. Nasa plano ng Savia Parkway ang dog park at courtyard parks. Makakatulong makita kung paano nakalagay ang mga ito, at kung ano ang papayagan para sa alaga, bago ninyo isipin yung outing na gusto ninyong ulitin. 🐾",
      "💬 GUSTO NINYONG MAKAHANAP NG LAKAD NA MAY SAYA PARA SA INYONG LAHAT?",
      "Reply ka kung gusto ninyong isama sa site viewing yung tanong kung saan makakapaglaro si Pochi habang nakakapagpahinga kayo."
    ],
    [
      "🛍️ “Pagbalik mo, gising pa ba ako?”",
      "MAY MABILIS SANA NA BILIHIN NA UMAABOT HANGGANG BEDTIME.",
      "May kulang na tubig sa bahay at may kailangang bilhin. Nagpaalam kang sandali lang. Pagbalik mo, nasa tabi ng unan ang librong pinili ni bunso. Nakatulog na siya habang naghihintay.\n\nKinabukasan, ibinigay niya ulit ang libro sa iyo. “Ito pa rin mamaya, ha?” Binuksan mo at may maliit na papel na nakasingit sa unang pahina. Inihanda na pala niya kung saan kayo magsisimula.",
      "Isang gabi lang iyon, pero napaisip ka kung gaano kadalas kumukuha ng oras ang maliliit na lakad. Having everyday essentials easier to plan around could mean more evenings when you get to finish the story together.",
      "Yung maliit na papel sa libro ang naalala mo nang mapag-usapan kung ano ang gusto ninyong mas madali sa susunod na bahay. Kasama sa plano ng Savia Parkway ang Community Service Center, na may nakalaang water refilling at convenience services. Kung babagay ang mga serbisyo kapag available na, baka may gabi na makakabalik ka habang gising pa ang naghihintay sa kuwento. 📖",
      "💬 ANONG ORAS SA BAHAY ANG GUSTO NINYONG MABAWI?",
      "Kung gusto ninyong makita kung paano puwedeng pagsabayin ang karaniwang errands, reply ka para maisama ang Community Service Center sa mga pag-uusapan sa pagbisita."
    ],
    [
      "📍 Kapag sabay kayong pumili, saan kayo unang hihinto?",
      "MAY MAGKAIBANG HINAHANAP KAYO, AT PAREHO ITONG MAHALAGA.",
      "Habang nakabukas ang project photos, gusto ng kasama mo na tingnan ang area para sa laro. Ikaw naman, napapaisip kung saan kayo puwedeng magpahinga. “Pareho naman tayong lilipat,” sabi niya habang ipinapasa ang phone.\n\n“Gusto kong may mapuntahan tayo kahit walang planong umalis nang malayo,” dagdag niya. Binalikan mo ang mga naka-save na larawan. Doon mo napansing magkaiba ang mga paborito ninyo, kaya mahirap pumili sa phone lang.",
      "Tama siya. Mas magiging madali ang desisyon kung may malinaw kayong parehong inaabangan sa lugar. A visit can turn two separate wish lists into one conversation.",
      "Sa isang Savia Parkway site viewing, puwede ninyong sundan ang dalawang gusto ninyong gawin. Tingnan sa plano kung saan ang play at wellness spaces, saka alamin kung ano ang makikita sa araw mismo. Mas madaling mag-usap pag-uwi kapag pareho na ninyong nailarawan kung paano ninyo gustong gamitin ang hapon. 🌿",
      "💬 GUSTO NINYONG MAGLAAN NG ISANG LAKAD PARA MAKAPAGPILI NANG MAGKASAMA?",
      "Reply ka ng araw na libre kayong dalawa para ma-schedule natin ang Savia site viewing. Maglaan tayo ng oras para sa laro at pahingang pareho ninyong gustong makita."
    ]
  ],
  "Alara Village": [
    [
      "🍃 “May five minutes pa bago mo buksan ang laptop?”",
      "MAY ILANG SANDALING HINIHINTAY KA LANG NIYANG MAKASAMA.",
      "Maaga kang naabutan ni Ate na nagtitimpla ng kape. “Pwede bang sabay tayo sa labas?” Bubuksan mo na sana ang laptop. Pagtingin mo sa kanya, dala niya ang dalawang baso, parang napag-usapan na ninyo.\n\n“Tapos na ako maghanda,” sabi niya. “Five minutes lang talaga.” Tumigil ka sa pag-aayos ng charger. Kadalasan, ang naririnig mo sa umaga ay kung sino ang may kailangang dalhin. Ngayon may naglaan pala ng oras para sa iyo.",
      "Napansin mong tahimik lang siyang lumalapit kapag may iniisip. Sa bahay, laging may naririnig na tawag o may dumadaang kapatid. A few uninterrupted minutes might be all she needs to start talking.",
      "Naisip mong baka may sasabihin siya na mas madaling simulan kapag kayong dalawa lang. Kasama sa plano ng Alara Village ang Midparks. Kung babagay sa umaga ninyo ang lokasyon ng pocket park, puwede ninyong isipin ang limang minutong magkatabi habang mainit pa ang kape, bago magsimula ang tawag at mga bilin. ☕",
      "💬 KANINO MO GUSTONG MAIBIGAY ANG UNANG LIMANG MINUTO NG ARAW?",
      "Kung gusto mong makita kung saan puwedeng magsimula ang ganitong umaga, message mo ako tungkol sa nakaplanong Midparks."
    ],
    [
      "🏀 “Tres lang bago umuwi?”",
      "MAS MADALING MAGING ACTIVE KAPAG MAY PERSONAL KANG INAABANGAN.",
      "Nakita mo si Kuya na nagda-dribble sa may pinto. Gusto niyang mag-practice, pero puno ang court na dinadayo ninyo. Pagdating sa bahay, sa video na lang niya pinanood kung paano magbitaw ng bola.\n\n“Two shots lang sana,” sabi niya sa daan pauwi. Naririnig pa ninyo ang laro sa court habang naglalakad kayo palayo. Hindi niya kailangan ng buong game. Gusto lang niyang mapaulit hanggang makuha niya ang bitaw.",
      "Nang minsang sinamahan mo siya sa practice, tuwang-tuwa siyang ikaw ang taga-rebound. Doon mo naisip na may paraan palang gumalaw kayong dalawa na walang kailangang sundang workout plan. You get a little exercise and a lot more time with him.",
      "Yung dalawang tira na hinihingi niya, puwede ring maging oras ninyong dalawa. May Tri-Court na nakaplano sa Alara Village. Kapag available na ito at kung swak ang magiging oras at rules, imagine mong nakapuwesto ka sa ilalim ng ring, hinihintay ang isa pang tres niya. 🏀",
      "💬 SINO ANG MAGRE-REBOUND SA UNANG TRES NIYA?",
      "Gusto ninyong makita kung saan nakalagay ang Tri-Court sa Alara plan? Message mo ako para ma-explore ninyo kung puwedeng bumagay ang court sa linggo ninyo."
    ],
    [
      "🍂 “Dito ba talaga galing ’yung tunog?”",
      "MAY WEEKEND NA MAS MASAYA KAPAG WALANG HINAHABOL.",
      "Dinala ni Ate ang maliit niyang sketchpad sa labas. May narinig siyang ibon pero natuloy kayo sa errands bago niya malaman kung saan galing. Sa gabi, gumuhit siya ng punong wala pang laman ang mga sanga.\n\n“Hindi ko alam kung anong ibon,” sabi niya, sabay sara ng sketchpad. Tiningnan mo ang listahan ng bilihin na na-check ninyo noong umaga. Natapos lahat, pero doon mo rin naalala kung ano ang hindi ninyo nabigyan ng oras.",
      "Naisip mong ang gusto niya pala ay oras na tumingin at makinig. Minsan kasi, pati ang weekend ninyo parang checklist. A slow morning could give her time to finish noticing what she started to draw.",
      "Yung drawing na bitin ang magandang gawing paalala na minsan, sapat nang may umagang puwede kayong huminto. Nasa plano ng Alara Village ang Forest Park. Depende sa magiging daan at access, baka may lakad na siya ang pipili ng punong titigilan at ikaw ang may oras hintaying matapos ang guhit. 🌿",
      "💬 PAANO KUNG MAY ORAS PANG IDAGDAG ANG HULING GUHIT?",
      "Kung ganitong Sabado ang gusto ninyong subukan, reply ka para makita ninyo kung saan nakaplano ang Forest Park."
    ],
    [
      "🛝 “Siya rin yata ’yung kalaro ko kahapon.”",
      "NAUUNA MINSAN ANG MGA BATA SA PAKIKIPAGKILALA.",
      "Nag-abutan sila ng chalk sa labas ng tindahan. Kinabukasan, nakita ni bunso ulit ang bata at kumaway agad. Ikaw naman, hindi pa alam kung anong sasabihin sa magulang niyang nakatayo rin doon.\n\n“May kulay blue pa kami. Bukas ulit,” sabi ni bunso habang pauwi kayo. Pagdating ng susunod na araw, siya na ang tumawag sa bata gamit ang pangalan nito. Sa iyo rin unang nagtanong yung magulang kung saan masarap bumili ng pandesal.",
      "Nang nagtanong ka kung kanino yung chalk, napunta ang usapan sa baon at sunduan. Napansin mong gumagaan ang pakiramdam kapag may pamilyar nang mukha. You can imagine the children making friends while the grown-ups get to know each other at their own pace.",
      "Mas madaling magkita ulit kapag may lugar na gusto ninyong balikan. May children’s play area na nakaplano sa Alara Village. Habang tinitingnan ninyo ito sa mapa, isipin ang hapon na may kalaro na ulit si bunso at may makakakumustahan ka habang hinihintay siyang matapos. 🛝",
      "💬 GUSTO MO RING MAKAKILALA NG MGA KAPITBAHAY NANG GANITO KASIMPLE?",
      "Message mo ako kung gusto mong makita kung paano nakapuwesto ang play area kaugnay ng mga bahay. Doon mas madaling ma-imagine kung saan puwedeng magsimula ang mga pagkakakilala."
    ],
    [
      "🏐 “Kumpleto ang magpipinsan. May laro ba tayong panglahat?”",
      "MAY MGA REUNION NA MAS NAALALA DAHIL SA LARO.",
      "Sa huling reunion, may dalang volleyball si Tita. Nasa bag lang ito buong hapon dahil walang court na nakasama sa plano. Nauwi sa picture ang mga pinsang bihirang magkita, tapos uwian na rin.\n\n“Dalhin mo ulit next time,” sabi ng pinsang bihirang makauwi. Sumagot si Tita, “Gusto ko sanang kayo-kayo mismo ang maghati ng team.” Doon mo naisip kung gaano kaiksi ang minsang pagkikita nila kapag puro upuan at picture ang nakahanda.",
      "Naalala mo kung gaano sila katagal magbiruan noong huli silang nakapaglaro. May paraan palang gawing mas personal ang reunion. You can plan around something they actually like doing together.",
      "Baka ang kailangan lang sa susunod na reunion ay isang larong gustong salihan ng mga pinsan. Kasama sa plano ng Alara Village ang Tri-Court, na dinisenyo rin para sa volleyball. Kung papayagan ng magiging rules at schedule, imagine ninyo yung tawanan habang binubuo pa lang nila ang teams. 🏐",
      "💬 SINO KAYA ANG UNANG MAGBUBUO NG TEAM KAPAG KUMPLETO ANG PINSAN?",
      "Kung gusto mong gawing bahagi ng pagtingin sa Alara ang laro ng magpipinsan, reply ka para maisama natin ang Tri-Court sa usapan sa site viewing."
    ],
    [
      "💦 Magkasama sa Sunday, kahit magkaiba ang gustong gawin",
      "MAY GUSTONG MAG-SWIMMING. MAY GUSTO LANG MAUPUAN AT MAKAKUWENTUHAN.",
      "“Sasama ako basta may mapapahingahan,” sabi ni Tita. Gusto ng bunso mag-swimming, pero sa huling lakad, naghiwalay din kayo dahil iba-iba ang kailangang puntahan. Pag-uwi, pareho silang pagod at halos walang kuwentong napagsaluhan.\n\nPagbalik ninyo, si Tita ang nagtanong kung ano ang pinakamasaya sa swimming. Nagsimulang magkuwento si bunso, pero naputol nang may magyaya nang umuwi. Napaisip kang baka mas masaya kung naroon din siya sa mga sandaling pinagtatawanan ng lahat.",
      "Napaisip ka kung gaano kasarap ang isang lakad na may choice bawat isa. A family day can feel easier when some of you want to move and others want to take it slow.",
      "Yung hapon na pareho silang may ikukuwento ang mas magandang isipin habang tumitingin kayo. Magkasama sa Alara Village plan ang clubhouse at pool. Kapag malinaw na kung paano magagamit ang mga ito, mas madali ninyong matitimbang kung bagay sa family Sunday na may oras lumangoy si bunso at may pagkakataong makasama si Tita. 💙",
      "💬 PAANO KUNG MAKASAMA SI TITA SA BUONG HAPON, KAHIT HINDI SIYA LUMANGOY?",
      "Kung gusto ninyong makita kung paano magkakaugnay ang pool at clubhouse sa plano, reply ka para maisama natin sila sa mga titingnan sa Alara."
    ],
    [
      "🌱 Kapag ayaw na niya ng duyan, saan kaya siya dadalhin ng mga kaibigan niya?",
      "HABANG LUMALAKI SIYA, NAG-IIBA RIN ANG GUSTO NIYANG GAWIN SA LABAS.",
      "May lumang video siya sa duyan, tawang-tawa tuwing itinutulak mo. Ngayon, may dalang bola na siya at sarili nang plano tuwing hapon. “Pwede ba akong makipaglaro kina Kuya?” tanong niya habang nagsusuot ng sapatos.\n\nHabang hinihintay mo siyang bumalik, napansin mong hindi na ikaw ang unang hinahanap niya kapag may gustong laruin. Masaya ka para sa kanya. Iniisip mo rin kung anong klaseng lugar ang makakatulong na magkaroon siya ng sariling pakikipagkaibigan habang nandoon ka pa rin para sumuporta.",
      "Mabilis palang magbago ang kailangan ng pamilya. Gusto mo pa ring may dahilan siyang lumabas, kahit iba na yung saya niya ngayon. A community plan is worth looking at through more than one stage of childhood.",
      "Habang nagbabago ang paborito niyang laro, natural na magbago rin ang lugar na hahanapin ninyo. Nasa plano ng Alara Village ang play area at Tri-Court. Kung babagay ang magiging access sa pamilya, puwedeng may mapupuntahan siya ngayon na kasama ka, at may ibang larong matutuklasan niya paglaki. 💚",
      "💬 ANONG KLASE NG HAPON ANG GUSTO MONG MAABUTAN NIYA HABANG LUMALAKI?",
      "Kung gusto mong makita ang Alara sa mata ng batang lumalaki, reply ka para maisama natin ang play area at Tri-Court sa site viewing."
    ],
    [
      "📍 “Kasama ba sa pagtingin ang mga lugar sa labas ng bahay?”",
      "MAY INAABANGAN DIN ANG MGA BATA SA POSIBLENG PAGLIPAT.",
      "Habang nag-uusap kayo tungkol sa bahay, tinanong ni bunso kung sasama ba siya sa pagtingin. Akala mo dahil gusto niyang mamili ng kuwarto. “Gusto ko lang malaman kung saan tayo puwedeng maglaro,” sabi niya.\n\n“Pwede ko bang makita kahit nasa mapa lang?” dagdag niya. Dati puro sukat at kuwarto ang pinag-uusapan ninyo, kaya madali sanang hindi mapansin ang tanong. Nang sabihin mong isasama mo iyon, siya na ang nagtanong kung kailan kayo libre.",
      "Naisip mong may sarili rin pala siyang gustong makita bago niya ma-imagine ang paglipat. A viewing can give everyone a chance to ask the question that matters to them.",
      "Isama ninyo yung tanong ni bunso kapag tumingin kayo sa Alara Village. Puwedeng pag-usapan ang nakaplanong play area at Forest Park at alamin kung ano ang makikita sa site at kung alin ang maipapakita sa mapa. Pag-uwi, may sarili rin siyang maikukuwento tungkol sa napag-aralan ninyong lugar. 🌳",
      "💬 GUSTO NINYONG ISAMA SA VIEWING ANG TANONG NI BUNSO?",
      "Reply ka ng araw na libre ang pamilya para ma-schedule natin ang Alara site viewing. Isama natin sa pagtingin ang dalawang lugar na gustong malaman ni bunso."
    ]
  ],
  "Lancaster New City": [
    [
      "🌳 Nabasa mo ba ang huling pahina ng komiks niya?",
      "MAY ORAS PA SANA PARA SA ISANG KUWENTO BAGO MAGHIWA-HIWALAY.",
      "Maaga kayong natapos kumain. Naglabas si Kuya ng notebook para ipakita ang comic strip niya. Maya-maya, may humingi ng charger at may kailangang hugasan. Naitupi niya yung pahina bago mo pa mabasa ang ending.\n\n“May surprise sa dulo,” sabi niya bago ibalik sa bag ang notebook. Narinig mo, pero nang matapos ka sa kusina ay naghahanda na rin siya para bukas. Saglit kayong magkasama at saglit din palang naputol ang oras niya.",
      "Sa pagligpit mo, nakita mong ikaw pala ang ginuhit niyang kasama sa huling frame. Minsan kailangan lang ninyo ng ibang lugar para walang susunod na gawaing sumingit sa usapan. A short walk could give you that time.",
      "Baka kailangan lang ninyo ng lugar na puwedeng lakaran nang hindi agad may susunod na bilin. May open spaces at mga daang may puno sa Lancaster New City. Kung may puwedeng daanan mula sa lugar na pinagpipilian ninyo, imagine na sa dulo ng maikling ikot, nabasa mo na rin ang huling pahina. 🌳",
      "💬 SAAN KAYA KAYO PUWEDENG HUMINTO PARA MARINIG ANG ENDING?",
      "Kung gusto mong malaman kung saan kayo puwedeng huminto para sa kuwentuhan, reply ka at silipin natin ang mga open space sa Lancaster."
    ],
    [
      "👟 “Sabay na tayo, para hindi ako mahiya.”",
      "MAS MADALING MAGSIMULA KAPAG MAY KASAMA KANG BAGUHAN DIN.",
      "Tatlong beses nang niyaya ng kapatid mo si Mama na sumayaw sa harap ng TV. “Nakakahiya, baka mali ang steps ko,” sagot niya. Nang minsang natuloy silang dalawa, tumawa siya nang mapansing pareho pala silang naliligaw sa beat.\n\n“Ulitin natin yung una,” sabi ni Mama habang hinahanap ulit ang kanta. Ilang beses na siyang nagsabing gusto niyang gumalaw nang mas madalas. Nahihiya lang siyang pumasok sa bagong activity kapag pakiramdam niya dapat marunong na agad.",
      "Pagkatapos, si Mama pa ang nagtanong kung kailan ulit. Doon mo naisip na baka ang hinahanap niya ay kasama na puwedeng tumawa habang natututo. Exercise can feel less like an obligation when the company feels right.",
      "Kung may gustong kasama si Mama habang natututo, magandang alamin kung anong activities ang puwedeng salihan nang sabay. Kabilang ang Zumba sa mga halimbawa ng GalingLNC community activities sa Lancaster New City. Nag-iiba ang schedule at kung sino ang puwedeng sumali, kaya magandang malaman kung may session na bagay sa kanilang dalawa. 👟",
      "💬 MAY GUSTO KA BANG MAKASAMA SA UNANG SAYAW?",
      "Message mo ako kung sabik na si Mama sa isa pang sayaw. Alamin natin kung alin sa mga community activity ang puwede nilang subukan nang magkasama."
    ],
    [
      "🚌 “Pwede bang ako ang pumili ng bababaan natin?”",
      "MAY SABADONG MASAYA KAHIT ISANG BAGONG STOP LANG.",
      "Naglalabas ka na ng susi nang itanong ni Ate kung puwedeng hindi puro hatid at sundo ang lakad ninyo. Gusto raw niyang sumubok ng ibang paraan ng pag-ikot. Ang problema, kapag hindi malinaw ang sakayan at oras, ikaw rin ang nag-aalala kung paano kayo uuwi.\n\nIpinakita ni Ate ang maliit na listahang sinulat niya. Isang stop lang pala ang nasa isip niya. “Ako bahala kung anong gagawin natin pagdating,” sabi niya. Ikaw naman, iniisip kung kakayanin ninyong umuwi nang hindi nagmamadali.",
      "Napaisip kang masaya sigurong siya ang may maliit na plano ngayong weekend. You could explore at her pace if you both know how to get back.",
      "Kung malinaw ang pauwi, puwede mong hayaang si Ate ang pumili ng isang stop. May LNC Link na transport service sa Lancaster New City. Kapag alam ninyo ang ruta, oras at access na puwede sa inyo, mas madaling isipin ang Sabadong ang inaabangan ay kung saan kayo bababa. 🚌",
      "💬 ANONG KLASE NG LAKAD ANG GUSTO NINYONG MAGAWA NANG HINDI PURO HATID-SUNDO?",
      "Kung gusto ninyong ma-explore ang Lancaster na si Ate ang pipili ng stop, message mo ako para makita ninyo kung aling LNC Link route ang puwedeng pagbasehan."
    ],
    [
      "🤝 “Ikaw rin pala ’yung sumisigaw sa game!”",
      "MINSAN ANG UNANG KUWENTUHAN, NAGSISIMULA SA PAREHONG SINESUPORTAHAN.",
      "Sa isang barangay game, may katabi kang magulang na tuwing may sablay, napapahawak din sa ulo. Pagkatapos, nagkasabay kayo sa labas at doon pa lang nagkapangalanan. Kinabukasan, may kumaway sa iyo na dati dinadaanan mo lang.\n\nNang magkita ulit kayo, “Kumusta na yung tuhod ni Kuya?” agad ang tanong niya. Naalala niya pala yung sinabi mo sa laro. Nakagaan sa pakiramdam ang may makilala sa labas na alam nang kaunti tungkol sa pamilya mo.",
      "Naalala mo iyon nang maisip ninyong lumipat. Minsan ka lang naman mangangailangan ng dahilan para magsabi ng hi bago maging pamilyar ang mga mukha. A game can give neighbors something to talk about beyond the weather.",
      "Ganyan minsan nagsisimula ang pakiramdam na kilala ka sa isang lugar. Kabilang ang basketball leagues sa mga halimbawang community programs ng GalingLNC sa Lancaster New City. Nag-iiba ang schedule at participation, pero puwedeng makita kung may larong sabik panoorin o salihan ng pamilya. 🏀",
      "💬 GUSTO MO RING MAKAKILALA NG TAO HABANG MAY SINUSUPORTAHANG LARO?",
      "Kung gusto ninyong makilala ang Lancaster sa pamamagitan ng mga larong inaabangan ng mga kapitbahay, message mo ako tungkol sa mga activity ng GalingLNC."
    ],
    [
      "🎉 Kasya ang handa. Kasya ba ang kuwentuhan?",
      "ANG GUSTO NI NINANG, MAKASAMA ANG MGA BIHIRANG UMUWI.",
      "May dalang pansit si Ninang at may nag-set up ng mesa sa sala. Nang dumating ang mga pinsan, naging pila ang pagdaan mula kusina hanggang pinto. Pagkatapos kumain, doon pa sana magsisimula ang kuwentuhan, pero may mga nakatayo nang naghahanap ng mauupuan.\n\nMay isa pang pinsang humabol mula sa trabaho. Pagdating niya, nakasara na ang mga lalagyan para magligpit. “Kahit kape man lang?” tanong ni Ninang. May gustong magpaiwan, pero halos wala nang mapagsabayan na upuan.",
      "Pagkaalis nila, sabi ni Ninang, “Parang hindi man lang tayo nakapag-usap.” Doon mo naisip kung bakit may halaga ang lugar na babagay sa laki ng pamilya. You want people to be able to settle in after the food is served.",
      "Ang gusto ni Ninang ay lugar na may puwang pa rin para sa huling dumarating. May function hall sa Leighton Hall Clubhouse ng Lancaster New City. Kailangan munang alamin ang booking at access rules, pero kung akma ito sa pamilya, puwedeng isipin ang salu-salong humahaba pa sa kape, kahit ubos na ang pansit. 🎈",
      "💬 MAY SALU-SALO BA KAYONG GUSTONG MAENJOY HANGGANG SA HULING KUWENTO?",
      "Kung may salu-salo kayong gustong gawing reference, reply ka para maisama natin ang Leighton Hall sa mga pag-uusapan sa site viewing."
    ],
    [
      "🌿 “Sumama ako para magpahinga rin, ha.”",
      "PUWEDENG IISANG LAKAD KAHIT IBA-IBA ANG PACE.",
      "Sa huling outing, gusto ni Kuya paikot-ikot, habang si Mama may dalang libro at gustong tumigil muna. “Mauna na kayo,” sabi niya. Pagbalik ninyo, tapos na siyang magbasa at naghihintay na lang kayong umuwi.\n\n“Okay lang ako dito,” sabi ni Mama nang balikan siya ni Kuya. Niyaya pa rin niya itong maupo sandali para ikuwento kung saan ito umikot. Napansin mong pareho silang mas masaya noong nakaupo na silang magkatabi.",
      "Naisip mong puwedeng magkasama pa rin kahit may gustong maglakad at may gustong huminto. The best outing might leave room for both without making anyone feel left behind.",
      "Baka sapat na ang lugar na puwedeng lakaran ni Kuya habang may mapagpapahingahan si Mama. May open spaces at mga daang may puno sa Lancaster New City. Depende sa aktuwal na lugar at access, puwede ninyong tingnan kung saan matatapos ang ikot sa iisang kuwentuhan. ☀️",
      "💬 MAY LAKAD BA KAYONG GUSTONG GAWIN NANG WALANG NAGMAMADALI?",
      "Kung gusto ninyong makita kung saan babagay ang pace ni Kuya at ni Mama, reply ka para maisama natin ang open spaces sa pagbisita sa Lancaster."
    ],
    [
      "⛪ “Kape muna tayo pagkatapos?”",
      "MAY RITWAL NG PAMILYA NA GUSTO NINYONG DALHIN KAHIT LUMIPAT.",
      "Tuwing Linggo, si Lola ang unang handa. Pagkatapos ng misa, may gustong dumaan para magkape, pero sa dami ng kailangang habuling sakay, nauuwi sa magkakahiwalay na uwi. “Next week na lang uli,” sabi niya sa group chat.\n\nPag-uwi, nag-send si Lola ng picture ng tasa sa bahay. “Ito muna,” sabi niya. Napangiti ka, pero naisip mo kung gaano na kayo katagal walang Linggong nakaupo nang sabay pagkatapos ng misa.",
      "Kapag iniisip ninyo ang paglipat, naiisip mo ring baka mas madalang na kayong magkasabay. May halaga yung ordinaryong Sunday kung iyon ang pagkakataon ninyong kumustahin ang isa’t isa. You can look for a place that fits the rituals you already love.",
      "Yung picture ng tasa ang dahilan para isama ang Sunday routine sa pagtingin ninyo. Nasa Lancaster New City ang Parish of the Holy Family. Kapag nakita ninyo kung paano ito kaugnay ng iba ninyong pupuntahan, mas madaling matimbang kung may oras pa para sa kape pagkatapos ng misa. ☕",
      "💬 ANONG BAHAGI NG LINGGO ANG GUSTO NINYONG MANATILING MAGKAKASAMA?",
      "Kung gusto ninyong sundan ang Linggo na sabay-sabay pa rin kayo pagkatapos ng misa, reply ka para maisama ang parish sa mga titingnan sa site viewing."
    ],
    [
      "📍 “Pwede bang ang tingnan natin ay isang araw, hindi lang isang bahay?”",
      "MAS MADALING PUMILI KAPAG NAIISIP NINYO ANG ORDINARYONG ARAW.",
      "Habang nagbabasa kayo ng project details, nagtatanong ang kasama mo tungkol sa pag-ikot. Ikaw naman, gusto mong malaman kung saan puwedeng lumabas sandali ang pamilya. Bawat tanong may sariling sagot sa phone, pero mahirap pa ring buuin kung paano magsasama-sama ang mga iyon.\n\nItinabi mo ang phone at tinanong siya kung ano ang una niyang gagawin kung nakatira na kayo roon. Magkaiba ang sagot ninyo. Doon ninyo napansing pareho pala kayong gustong makita kung kakayaning pagsabayin ang kani-kaniyang routine.",
      "Naisip ninyong mas may saysay kung susundan ninyo ang isang simpleng routine na posibleng gawin, mula sa sakayan hanggang sa lugar na puwedeng lakaran. Seeing how the stops fit together can make the next decision easier.",
      "Sa Lancaster New City, puwedeng gawing bahagi ng site viewing ang pagtingin kung paano magkakaugnay ang mga stop ninyo. Pag-usapan ang LNC Link at pumili ng open space na puwedeng mapuntahan sa araw na iyon. Pag-uwi, may mas konkreto kayong mapag-uusapan tungkol sa isang araw na may sariling routine ang bawat isa. 🌳",
      "💬 GUSTO NINYONG SUBUKANG SUNDAN ANG ISANG ORDINARYONG ARAW SA LANCASTER?",
      "Reply ka ng araw na maluwag ang pamilya para ma-schedule natin ang Lancaster site viewing na nakasunod sa gusto ninyong makita sa isang ordinaryong araw."
    ]
  ]
};
// Viati Homes review copy. The live template maps and resolver stay unchanged until integration.
var NE_VIATI_BUYER_FOLLOWUP_DRAFTS_ = {
  NE_HOT_AMENITY_FOLLOWUPS_: {
    "Viati Homes": [
      [
        "🛝 Bakit may guhit na dagat sa sahig?",
        "Gusto niyang makalaro ka bago maghapunan.",
        "“Pa, huwag kang tatapak sa dagat!” May guhit na papel sa sahig, mula sofa hanggang kusina. Kailangan mong dumaan para maghain. Nang iligpit mo ang papel, tiniklop ni bunso pati ’yung bangkang ginawa niya para sa iyo.",
        "“Bukas na lang tayo maglaro?” tanong niya. Doon mo napansing handa ka namang makipaglaro kahit saglit. Sadyang iisang daan ang ginagamit ninyo para maglaro at maghanda ng hapunan.",
        "Habang pinag-iisipan ninyo ang Viati Homes, puwedeng itanong ang tungkol sa Children’s Play Area na nakalista sa project site. Kailangan pang kumpirmahin ang status at access. Kung magagamit ito, may lugar na puwedeng paglaruan sa labas sa mga hapong may oras pa kayong dalawa.",
        "Baka sa susunod, may oras ka pang tumawid sa dagat bago maghain.",
        "Reply lang po ng “Play Area” kung gusto ninyong ipa-check ang status nito."
      ],
      [
        "🍃 Bakit nasa palad mo pa rin ang susi?",
        "May ilang minutong gusto mong angkinin bago magsimula ulit ang gabi.",
        "“Upo ka muna, Ate,” sabi ng kapatid mo pag-uwi mo. Napaupo ka nga, pero sa tabi ng TV na pinapanood ni Tatay. Paglabas mo sa tapat, may tricycle na naghihintay sa kapitbahay. Pagbalik mo sa loob, hawak mo pa rin ang susi.",
        "“May iniisip ka pa?” tanong niya. “Gusto ko lang muna ng tahimik.” Noon mo nasabi kung ano pala ang kailangan mo pagkatapos ng mahabang shift. Kahit ilang minutong nakaupo lang bago mag-asikaso ng hapunan.",
        "May Quiet Zone na inilalarawan ang Viati Homes bilang isang konsepto para sa pahinga. Kung maisakatuparan ito at babagay sa oras ng uwi mo, may isa ka pang mapagpipiliang lugar para saglit na magpahinga sa labas. Kailangan pang kumpirmahin ang status at access.",
        "Baka sa ilang gabing mabigat ang shift, may pagkakataon kang ibaba muna ang susi at maupo.",
        "Reply lang po ng “Quiet Zone” kung gusto ninyong alamin kung may update na tungkol dito."
      ]
    ]
  },
  NE_BUYER_FOLLOWUPS_3_TO_10_: {
    "Viati Homes": [
      [
        "🌱 Sino ang marunong pumili ng dahon ng sili?",
        "May gustong ituro si Lola habang may oras kayong magkasama.",
        "“Lola, alin diyan ang isasahog sa tinola?” tanong ni Apo sa video call. Inilapit ni Lola sa camera ang dahon. Lumabo ang picture. Nang mawala ang signal, naiwan sa mesa ang dalawang dahong pinagpipilian niya.",
        "Pagbalik ng tawag, sabi ni Lola, “Pag magkasama tayo, papahawakan ko sa ’yo.” Napaisip ka kung ilang beses na nilang ipinagpaliban ang ganitong simpleng pagtuturo hanggang sa susunod na reunion.",
        "Sa Viati Homes, kabilang sa mga proposal ang Herbal & Vegetable Garden. Kailangan pa itong kumpirmahin ng developer, pati kung paano ito magagamit ng mga residente. Kung matuloy, puwedeng maging lugar ito para sabayan ni Apo si Lola sa pagkilala ng mga halaman at marinig ang kuwento sa likod ng niluluto niya.",
        "Ang saya sigurong marinig ulit ang “alin diyan?” habang may dahon na talagang mahahawakan si Apo.",
        "Reply po ng “Garden” kung gusto ninyong itanong natin kung ano na ang plano para rito."
      ],
      [
        "👟 Bakit tuyo pa rin ang sapatos ni Mama?",
        "Kung may lugar para sa maikling lakad, mas madaling magsabay.",
        "Dalawang linggo nang nasa ilalim ng bangko ang walking shoes ni Mama. “Suot mo na, Ma. May twenty minutes tayo,” sabi ni Ate. Inisip ni Mama ang tatawiring kalsada bago makarating sa dati nilang nilalakaran. “Pagdating natin doon, babalik na rin tayo.”",
        "Naiwan ulit ang sapatos. Napansin ni Ate na pareho naman silang gustong gumalaw bago magsimula ang araw. Kapag kailangan pang bumiyahe, mahirap magkasya ang lakad sa oras bago ang pasok.",
        "Nakalista sa Viati Homes ang Walking & Jogging Path. Puwedeng ipa-check ang status, ruta, at kung kailan ito magagamit. Kung pasok ang lokasyon sa routine ninyo, puwedeng magsimula si Mama sa sariling pace habang may kasama siyang nakakakuwentuhan.",
        "Isang maikling ikot ang iniisip ni Mama noong inilabas niya ang sapatos. Puwedeng iyon mismo ang gawing basehan ng tanong ninyo.",
        "Reply lang po ng “Walking Path” kung gusto ninyong ipa-check ang ruta at kasalukuyang status."
      ],
      [
        "🐾 Bakit kasama na naman sa packing list ang tali ni Bisco?",
        "May gustong isama si Bunso sa Sabadong lakad.",
        "“Kasama si Bisco, di ba?” May baon na si Bunso at nakahanda na ang tali. Noong huling lakad ninyo, kinailangan pang alamin kung tumatanggap ng aso ang pupuntahan. Nauwi sa pagsalitan ninyong magbantay sa bahay.",
        "Napansin mong may dala nang sariling tubig si Bunso para kay Bisco. Siya pala ang pinakagustong maglakad kasama ang aso, lalo na sa Sabadong wala siyang pasok.",
        "May Pet-Friendly Park na proposed sa Viati Homes, subject sa confirmation ng developer. Kung matuloy at angkop ang magiging rules sa inyo, puwedeng magkaroon ng lugar sa community para samahan si Bisco sa labas kahit wala kayong planong bumiyahe.",
        "Baka ang unang aabutin ni Bunso sa isang libreng Sabado ay ’yung tali na nakasabit sa pinto.",
        "Reply po ng “Pet Park” kung gusto ninyong itanong ang status at kung may pet rules nang puwedeng i-share."
      ],
      [
        "👋 Sino ang babatiin ni Tatay sa susunod?",
        "Mas madaling maging pamilyar ang lugar kapag may pagkakataong magkuwentuhan.",
        "Sa labas ng bahay, inabot ni Tatay ang nahulog na bayong ng kapitbahay. “Salamat po. Kayo pala ’yung bagong lipat?” Saglit silang nag-usap bago dumating ang sundo. Pagpasok ni Tatay, sabi niya, “Hindi ko man lang natanong ang pangalan.”",
        "Matagal nang sanay si Tatay na may nakakausap habang bumibili sa dati ninyong lugar. Naisip mo kung gaano kalaking bagay sa kanya ang makakita ulit ng pamilyar na mukha sa isang ordinaryong araw.",
        "Ang Community Plaza ng Viati Homes ay envisioned bilang shared gathering space. Kailangan pang kumpirmahin ang project status at paggamit nito. Kung matuloy, puwedeng magkaroon ng lugar para sa mga pagkakataong magkita at magkumustahan ang magkakapitbahay.",
        "Minsan sapat na ang isa pang pagkikita para matuloy ni Tatay ang tanong na naiwan sa may bayong.",
        "Reply lang po ng “Plaza” kung gusto ninyong malaman kung ano na ang confirmed tungkol dito."
      ],
      [
        "🎂 Bakit ayaw pang alisin ni Lola ang kandila?",
        "Gusto niya ng isang litrato na kumpleto kayo.",
        "“Sandali, wala pa si Tito sa picture,” sabi ni Lola. Sa sikip ng inuupahan ninyong sala, may kailangang tumayo sa may pinto para magkasya sa frame. Nang maayos na sana, may nagsimula nang magligpit para makadaan ang susunod na bisita.",
        "Pagtingin ni Lola sa mga kuha, tinanong niya kung may isa bang kasama ang lahat. Doon ninyo naisip na sa susunod na birthday, gusto ninyong may oras at puwang munang makaupo at magkakuwentuhan bago mag-picture.",
        "May proposed Garden Gazebo & Picnic Area sa Viati Homes. Subject pa ito sa confirmation ng developer. Kung matuloy at payagan ang maliliit na family gatherings, puwede ninyong pag-isipan ang simpleng meryenda sa labas para sa ganitong okasyon.",
        "Mauuna pa sigurong magkuwento si Lola bago tuluyang pumayag na hipan ang kandila.",
        "Reply po ng “Picnic Area” kung gusto ninyong ipa-check ang proposal at kung may guidelines na para sa paggamit."
      ],
      [
        "🏀 Bakit binaligtad ni Ate ang jersey niya?",
        "Gusto niyang may mapagpraktisan bago siya maglaro sa harap ng iba.",
        "Pag-uwi ni Ate, nakabaligtad ang jersey na sinuot niya sa school. “Naglaro ka ba?” tanong ni Tita. “Nagpasa lang ako. Nahihiya akong tumira.” Nag-alok si Tita na samahan siyang mag-practice, pero pagdating nila sa court na pinupuntahan nila, may laro na. Umuwi silang dala pa rin ang bola.",
        "Habang naglalakad pauwi, tanong ni Ate, “Puwede bang ikaw lang muna ang kasama ko sa practice?” Doon naintindihan ni Tita kung bakit gusto niyang makailang tira kasama ang isang taong komportable siya bago sumali sa laro.",
        "Kasama sa mga proposal ng Viati Homes ang Basketball / Multipurpose Court. Subject pa ito sa confirmation ng developer. Kung matuloy at magamit ng residents, may isa pa silang mapagpipiliang lugar para sa maikling practice at bonding.",
        "Sa susunod na isuot ni Ate ang jersey, baka may isang tira na siyang gustong subukan kahit may ibang nanonood.",
        "Reply lang po ng “Court” kung gusto ninyong ipa-check ang status at kung may detalye na tungkol sa paggamit nito."
      ],
      [
        "🛒 Sino na ang magbubuhat kapag may dalang sanggol?",
        "Habang lumalaki ang pamilya, nag-iiba pati ang simpleng pamimili.",
        "Isinulat mo ang gatas at bigas sa listahan. “Kaya mo ba lahat pauwi?” tanong ng asawa mo habang pinapatulog si Baby. Dati, sabay kayong namimili. Ngayon, isa ang naiiwan sa bahay at isa ang umuuwi na parehong puno ang kamay.",
        "Nang makauwi ka, sabi niya, “Ako na sana sa isang supot.” Nakadapa pa sa dibdib niya si Baby. Doon mo naisip na kahit kabisado ninyo ang errands noon, may mga lakad na kailangan nang ayusin ulit habang nagbabago ang routine ninyo.",
        "Sa Viati Homes, may planong Mini Golf Cart Grocery Assistance para makatulong sa pagdala ng pinamili mula sa Mini Mart hanggang sa bahay. Kailangan pang kumpirmahin ang availability at kung paano ito gagana. Kung matuloy, maaaring may alalay sa pag-uwi ng mas mabibigat na bilihin kapag mag-isa kang namimili.",
        "Kapag may isang natutulog na kailangang kargahin, malaking bagay ang may tumulong sa isang supot.",
        "Reply po ng “Grocery” kung gusto ninyong ipa-check kung may update na sa planned service."
      ],
      [
        "🚲 “Ma, saan ko kaya magagamit ’yung bike ko?”",
        "May gusto rin siyang makita sa araw ng viewing.",
        "Habang nakabukas ang project photos sa phone, inilapit ni Ate ang bisikletang maliit na sa kanya. “Pag lumipat tayo, saan ako puwedeng mag-bike?” Naisip mong kabisado ninyong mag-asawa ang mga tanong tungkol sa bahay. Wala pa pala kayong napag-uusapan tungkol sa gagawin niya paglabas ng pinto.",
        "Sa kalsada ninyo ngayon, may mga hapon na ibinabalik niya agad ang bike dahil maraming dumaraan. Kaya gusto mong kasama siya kapag tiningnan ninyo ang community. May sarili siyang alam tungkol sa rutang magiging komportable para sa kanya.",
        "May proposed Bike-Friendly Lanes ang Viati Homes, subject sa confirmation ng developer. Sa viewing, puwede nating alamin kung ano ang makikita sa site sa araw na iyon at itanong kung may proposed route nang maipapakita. Doon ninyo masusuri kung paano maaaring magkasya ang pagbibisikleta sa mga hapon ninyo.",
        "Baka pagkatapos ng viewing, mas malinaw na sa inyong dalawa kung anong klaseng daan ang gusto niyang padyakan.",
        "Reply lang po ng araw na libre kayong pamilya para ma-check natin ang available na site viewing sa Viati Homes."
      ]
    ]
  }
};

function ne_getActiveBuyerFollowupTemplates_(project) {
  var rows = NE_HOT_AMENITY_FOLLOWUPS_[project];
  if (!rows) return na_buyerFollowupTemplates_(project);
  return rows.concat(NE_BUYER_FOLLOWUPS_3_TO_10_[project]).map(function (row, index) {
    return {
      number: index + 1,
      days: 3 + index * 7,
      subject: row[0],
      body: row.slice(1).join('\n\n')
    };
  });
}

// Follow-up emails — Savia Parkway, Alara Village, and Lancaster New City
/* Project-specific follow-ups for inquiries in the configured source sheet. */
function na_buyerFollowupTemplates_(project) {
  var details = {
    "Savia Parkway": [
      [
        "🏡 Kailangan na namang iusog ang upuan?",
        "May sariling puwesto para sa homework at pahinga.\n\n“Sandali, Ma. Iuusog ko lang ’yung upuan.” 📚\n\nNakabukas na ang notebook ng anak ninyo nang may kukunin siya sa aparador. Sumabit ang pinto sa sandalan, kaya tumayo siya, iniusog ang upuan, at saka pa lang nakabalik sa homework. 🪑\n\nMabilis lang namang iusog ang upuan. Pero kapag gabi-gabi na, napapansin ninyong kailangan pa niyang mag-ayos ng puwesto bago makapag-focus.\n\n📐 Puwedeng iyon ang gawing basehan sa pagtingin sa Kamagong at Dao sa Savia Parkway. Sa floor plan ng Kamagong, na may dalawang kuwarto at isang banyo, puwede nating hanapin kung saan kasya ang desk kung magkasama sa kuwarto ang magkapatid.\n\nKung may natutulog na habang may nag-aaral pa, sulit ding tingnan kung paano magagamit ang dagdag na kuwarto sa Dao, na may tatlong kuwarto at tatlong banyo. Sa parehong plano, subukan nating sundan ang galaw na iyon: uupo, tatayo, bubuksan ang aparador. 🏡",
        "Sa setup ninyo ngayon, ano po ang madalas kailangang iusog bago makapag-homework ang anak ninyo? 💬"
      ],
      [
        "📍 Paano natin maisisingit ang Tanza sa Sabado?",
        "Isang viewing na kasya sa Sabado ninyo.\n\n“May practice pa si bunso sa Sabado. Baka hapon na tayo libre.” 📅\n\nNaka-save na sa family chat ang pin ng Savia Parkway. Habang pinag-uusapan ninyo ang Sabado, nasabi mong gusto mong makita ang ayos ng mga kuwarto. Ang kasama mo naman, iniisip kung komportable siyang magmaneho papunta roon kapag mag-isa siya. 🕒\n\nSa dami ng inaasikaso ninyo, mas madaling maglaan ng oras kapag malinaw kung ano ang gusto ninyong malaman sa pagpunta.\n\n🚗 Para sulit ang oras ninyo, puwede nating planuhin ang viewing sa Savia Parkway sa Tanza, Cavite kung gusto ninyong bumisita. Puwede naming ipa-confirm kung anong bahagi ng site o model ang puwedeng tingnan sa araw na libre kayo.\n\nKung ruta muna ang gusto ninyong tingnan, puwede ninyong sundan ito mula sa lugar na madalas ninyong pinanggagalingan. Saka ninyo pag-usapan sa bahay kung gusto ninyong ituloy ang viewing. 👨‍👩‍👧‍👦",
        "Kung sakaling makadaan kayo, ano po ang gusto ninyong makita mismo sa Savia Parkway? 💬"
      ]
    ],
    "Alara Village": [
      [
        "👵 Kapag dito natulog si Lola, sino ang lilipat?",
        "May sariling lugar si Lola para makapagpahinga.\n\n“Dito na matulog si Lola, Ma. Sa sala na lang ako.” 🛋️\n\nBinigyan pa siya ng anak ninyo ng paborito niyang unan. Bago humiga sa sofa, bumalik pa siya sa kuwarto para yakapin si Lola. ❤️\n\nKinabukasan, napaaga ang gising niya nang buksan ang ilaw sa sala. May magwawalis na, at may naghahanap na ng remote.\n\nMasaya kayong nakitulog si Lola. Napaisip lang kayo kung paano siya magkakaroon ng sariling lugar para magbihis at magpahinga, habang may tahimik pa ring matutulugan ang anak ninyo.\n\n🛏️ Puwedeng doon magsimula ang pagtingin sa Zila at Yana sa Alara Village. Sa parehong plano, may guest room kung saan puwedeng magpahinga si Lola. Sa plano ng Yana, may hiwalay ding family area kung saan puwedeng magkuwentuhan ang mga gising pa.\n\nHabang tinitingnan natin ang plano, isipin natin ang isang gabi na nandiyan si Lola, mula sa pag-aayos ng higaan hanggang sa unang gigising kinabukasan. Doon mas madaling makita kung anong ayos ang bagay sa inyo. 🏠",
        "Kapag nakikitulog po si Lola, ano ang gusto ninyong mas maging komportable para sa kanya? 💬"
      ],
      [
        "🚲 “Isang ikot pa, Ma.”",
        "Mas maraming hapong kasama ang pamilya sa labas.\n\n“Ma, tingnan mo! Kaya ko na!” 🚲\n\nNasa balikat mo pa ’yung pamunas nang makaliko si bunso nang walang alalay. Pagbalik niya sa tapat mo, mabagal na ang padyak pero ang laki pa rin ng ngiti niya. Pinagbigyan mo pa ng isang ikot.\n\nPag-uwi, ikinuwento niya agad kung paano siya nakapag-balance. Napaisip ka tuloy kung saan pa kayo puwedeng maglaan ng ganitong oras, kahit maikling lakad lang pagkatapos ng trabaho. ☀️\n\n🌳 Kung tinitingnan pa ninyo ang Alara Village, puwede nating silipin sa community plan kung saan ilalagay ang Forest Park at play area. Habang tinitingnan ninyo ang mapa, puwede ninyong isipin kung saan babagay sa routine ninyo ang mga simpleng lakad at laro sa labas.\n\nKasama rin sa plano ang clubhouse at pool. Puwede naming i-check kung ano ang makikita na sa site para malinaw kung ano ang nasa plano pa lang. 🗺️",
        "Ano po ang gusto ninyong magawa nang mas madalas sa labas kasama ang mga bata? 💬"
      ]
    ],
    "Viati Homes": [
      [
        "🛒 Bakit nasa unan pa rin ’yung libro?",
        "May puwang pa ba sa gabi para sa kuwentuhan?\n\n“Ma, basahin na natin ’yung libro?”\n\nKauuwi mo lang galing grocery. Nasa pintuan pa ang dalawang supot, may kailangang ilagay agad sa ref, at may kanin pang isasaing.\n\n“Pagkaligpit ko lang, anak.”\n\nNang makaupo ka sa tabi niya, nakapikit na siya. Nasa unan pa rin ’yung librong pinili niya. Doon mo naisip kung bakit bitin ang gabi. Yung sampung minutong inaabangan ninyo pareho, doon pa napunta sa pagbubuhat at pag-aayos ng pinamili.\n\nKung Viati Homes pa rin ang pinag-uusapan ninyo sa bahay, may planned service na puwedeng makatulong sa ganitong araw. Ang mini golf cart grocery assistance ay planong makatulong sa pagdala ng mga pinamili mula sa Mini Mart hanggang sa bahay. Kailangan pang kumpirmahin kung kailan ito magiging available at kung paano gagana ang service.\n\nKung matuloy ito, malaking bagay din ang may alalay sa mabibigat na supot. Pagdating sa bahay, baka may lakas ka pang umupo at marinig kung bakit paborito niya ’yung pahina na ayaw pa niyang ipasara.",
        "Reply lang po ng “Grocery” kung gusto ninyong ipa-check natin ang latest update sa planned service."
      ],
      [
        "🏀 Bakit isinama ni Kuya ang bola sa family chat?",
        "“Pa, turuan mo naman akong tumira.”\n\nSabado ng umaga nang i-send ni Kuya sa family chat ang picture ng bola niya. May kasamang message kay Papa. “Pa, turuan mo naman akong tumira.”\n\n“Game. Saan tayo?”\n\nNapatingin ka sa oras. May lakad kayo bago magtanghali, at kailangan pang bumiyahe papunta sa court na alam ninyo. Maya-maya, si Kuya na rin ang nagsabi, “Next time na lang, Pa.” Binalik niya sa ilalim ng upuan ang bola.\n\nIkaw ang nakapansin na bihira na siyang magyaya mula nang mag-high school. Kaya nang magtanong si Papa kung saan kayo puwedeng maglaro, naisip mo kung gaano kasarap kung may lugar sa mismong community para sa ilang tira at kuwentuhan bago tumuloy sa lakad.\n\nKung Viati Homes ang pinag-iisipan ninyo, kasama sa mga proposal ang basketball o multipurpose court. Subject pa ito sa confirmation ng developer. Sa site viewing, puwede ninyong makita ang community at itanong kung ano na ang malinaw tungkol sa court at sa posibleng puwesto nito.\n\nIsama ninyo si Kuya kung libre siya. Baka may gusto rin siyang itanong, lalo na kung iniisip na niya kung saan sila unang maglalaro ni Papa.",
        "Reply lang po ng araw na libre ang pamilya para ma-check natin ang available na site viewing sa Viati Homes."
      ]
    ],
    "Lancaster New City": [
      [
        "💻 May meeting ka, may nanonood sa sala",
        "May tahimik na puwesto kahit abala ang buong bahay.\n\n“Hinaan muna natin ’yung TV, ha. Ako na ’yung next sa meeting.” 💻\n\nTumango ang mga bata. Maya-maya, may natawa sa palabas at may tumawag mula sa kusina dahil handa na ang meryenda. Sakto namang ikaw na ang magsasalita, kaya nag-mute ka ulit at naghintay ng ilang segundo. 🔇\n\nGusto mo lang matapos ang tawag nang malinaw ang usapan. Gusto rin ng mga bata na ma-enjoy ang pahinga nila. Kung kasya ang work desk sa kuwartong puwedeng isara ang pinto, may sariling puwesto ka kapag nagsabay ang trabaho at oras ng pamilya. 🚪\n\n📐 Kung townhouse pa rin ang tinitingnan ninyo sa Lancaster New City, puwede nating gawing reference ang mga naunang inilabas na plano ng Alice at Thea. Parehong may tatlong kuwarto, kaya puwede nating tingnan kung saan kasya ang desk habang may puwang pa rin para sa ibang gamit ninyo.\n\nKung sabay-sabay din kayong naghahanda sa umaga, may isang banyo ang Alice at dalawa ang Thea sa mga planong iyon. Kapag malinaw na kung anong ayos ang kailangan ninyo, puwede naming i-check kung aling mga model ang available ngayon.",
        "Sa oras ng work calls ninyo, ano po ang madalas na nakakasabay na gawain sa bahay? 💬"
      ],
      [
        "🛒 Pagkababa sa sakayan, saan dadaan para bumili ng gatas?",
        "Tingnan kung paano magkakasya ang mga lakad sa araw ninyo.\n\n“Daan ka muna sa grocery. Naubos na ’yung gatas.” 🛒\n\nPauwi ka na nang mabasa mo ’yung message. Maya-maya, may pahabol si bunso na may kailangan daw dalhin sa school bukas. Napatingin ka sa oras at inisip kung saan puwedeng huminto bago umuwi para maghapunan. 🏫\n\nKung minsan lang, madali pang gawan ng paraan. Pero kapag madalas may ganitong pahabol, gusto mong malaman kung saan papasok ang school, grocery at sakayan sa rutang susundan ninyo araw-araw.\n\n📍 Kung binabalikan ninyo ang inquiry sa Lancaster New City, puwede nating tingnan sa mapa ang St. Edward School at The Square para sa mga bilihin. Subukan nating sundan ang karaniwang araw ninyo, mula sa hatid sa school hanggang sa huling bilihin bago umuwi.\n\nKung kasama sa plano ninyo ang pagsakay sa LNC Link bus, puwede rin nating hanapin ang Transport Hub at ipa-check ang kasalukuyang ruta at schedule bago kayo mag-visit. 🚌",
        "Sa karaniwang biyahe ninyo pauwi, saan po kayo madalas kailangang dumaan bago makarating sa bahay? 💬"
      ]
    ]
  }[project];
  return details.map(function (item, i) {
    return { days: i === 0 ? 3 : 10, subject: item[0], body: item.slice(1).join('\n\n') };
  });
}

function na_buyerFollowupSignoff_(project) {
  if (project === 'Viati Homes') return 'The Customer Care Team at Your Service\nViati Homes Naic, Cavite';
  if (project === 'Savia Parkway') return 'Team Savia Parkway\n📍 Brgy. Sanja Mayor, Tanza, Cavite';
  if (project === 'Alara Village') return NE_ALARA_TEAM + '\nIMSO Township · Brgy. Malagasang II, City of Imus, Cavite';
  return 'The Customer Care Team at Your Service';
}

// Active Savia Parkway follow-up images, in sequence order. Positions are paragraph indexes.
var NE_SAVIA_BUYER_FOLLOWUP_IMAGES_ = [
  [
    { before: 3, url: 'https://i.imgur.com/jscCQAt.jpeg', alt: 'Child waiting to play while a parent checks the time' },
    { before: 4, url: 'https://i.imgur.com/KvYfxd4.jpeg', alt: 'Illustration of a parent and child playing in a landscaped sandbox' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/sw4RZXI.jpeg', alt: 'Couple at the table looking for a quieter start to the day' },
    { before: 4, url: 'https://i.imgur.com/FQbc7jf.jpeg', alt: 'Illustration of a couple relaxing on mats in a green park' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/HrqchbK.jpeg', alt: 'Child playing cards while a parent looks at a phone' },
    { before: 5, url: 'https://i.imgur.com/SbZRFk0.jpeg', alt: 'Illustration of a parent and child playing cards together on a lawn' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/vEyvFuu.png', alt: 'Couple checking their progress during a walk around a parking lot' },
    { before: 5, url: 'https://i.imgur.com/Osjx7Z3.png', alt: 'Illustration of a couple playing pickleball together' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/pDPqN1I.jpeg', alt: 'Child looking outside while a parent is busy indoors' },
    { before: 5, url: 'https://i.imgur.com/ikZz7xk.jpeg', alt: 'Illustration of a parent and child pausing to look closely at plants' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/tQ6n63L.jpeg', alt: 'Neighbors passing each other on their street' },
    { before: 5, url: 'https://i.imgur.com/z4xGJV2.jpeg', alt: 'Illustration of neighbors chatting at a community hall gathering' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/dTnw39k.jpeg', alt: 'Relatives gathering around a table in a crowded living room' },
    { before: 5, url: 'https://i.imgur.com/jmfPkrU.jpeg', alt: 'Illustration of relatives celebrating together in a spacious hall' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/d1h9BMl.jpeg', alt: 'Tired family member sitting by the door beside a dog ready to go out' },
    { before: 5, url: 'https://i.imgur.com/XAOhN9V.jpeg', alt: 'Illustration of family members spending time with their dog in a fenced park' }
  ],
  [
    { before: 2, url: 'https://i.imgur.com/Kl8OwfH.jpeg', alt: 'Parent returning home to find a child asleep with a book' },
    { before: 5, url: 'https://i.imgur.com/wHRCfjT.jpeg', alt: 'Parent and child reading a bedtime story together' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/QyntupI.jpeg', alt: 'Family at the table discussing what they want from a new community' },
    { before: 5, url: 'https://i.imgur.com/u1oDNrq.jpeg', alt: 'Illustration of a family walking past landscaped play and recreation spaces' }
  ]
];

// Active Alara Village follow-up images, in sequence order. Positions are paragraph indexes.
var NE_ALARA_BUYER_FOLLOWUP_IMAGES_ = [
  [
    { before: 3, url: 'https://i.imgur.com/UhpSeTa.jpeg', alt: 'Lolo sitting apart while the family heads out' },
    { before: 4, url: 'https://i.imgur.com/b6P2HXB.jpeg', alt: 'Illustration of grandparents and children enjoying a park outing' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/thXV0j0.jpeg', alt: 'Parent and child making birthday plans at a crowded dining table' },
    { before: 4, url: 'https://i.imgur.com/dhrDV7c.jpeg', alt: 'Illustration of relatives celebrating a birthday in a spacious hall' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/8o5ZJxk.jpeg', alt: 'Daughter waiting while a parent is busy with everyday tasks' },
    { before: 5, url: 'https://i.imgur.com/uXxqsyk.jpeg', alt: 'Illustration of a parent and daughter spending quiet time outdoors' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/wa5GVQ5.jpeg', alt: 'Child with a basketball waiting beside a busy court' },
    { before: 5, url: 'https://i.imgur.com/eTpVGzf.jpeg', alt: 'Illustration of a parent and child practicing basketball together' }
  ],
  [
    { before: 4, url: 'https://i.imgur.com/M94S8LF.jpeg', alt: 'Girl with an unfinished nature sketch' },
    { before: 5, url: 'https://i.imgur.com/EBwz3zE.jpeg', alt: 'Illustration of a girl sketching outdoors with her family' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/m9xdMgU.jpeg', alt: 'Children meeting by a neighborhood store with little room to play' },
    { before: 5, url: 'https://i.imgur.com/0x3EJgb.jpeg', alt: 'Illustration of children playing together in an outdoor play area' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/66Fqb4q.jpeg', alt: 'Cousins holding a volleyball with no room to play during a reunion' },
    { before: 5, url: 'https://i.imgur.com/3AjeWPZ.jpeg', alt: 'Illustration of relatives playing volleyball together on a court' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/vcv2sEZ.jpeg', alt: 'Family members discussing different weekend plans' },
    { before: 5, url: 'https://i.imgur.com/3KZMud1.jpeg', alt: 'Illustration of family members swimming and relaxing near a clubhouse' }
  ],
  [
    { before: 4, url: 'https://i.imgur.com/Zfet1z3.jpeg', alt: 'Parent noticing different outdoor interests as their child grows' },
    { before: 5, url: 'https://i.imgur.com/5NcJrFD.jpeg', alt: 'Illustration of recreation spaces for younger and older children' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/hAb6iCs.jpeg', alt: 'Child asking the family where they could play near a future home' },
    { before: 5, url: 'https://i.imgur.com/XxIBuLW.jpeg', alt: 'Illustration of a family enjoying landscaped outdoor spaces' }
  ]
];

// Active Lancaster New City follow-up images, in sequence order. Positions are paragraph indexes.
var NE_LANCASTER_BUYER_FOLLOWUP_IMAGES_ = [
  [
    { before: 2, url: 'https://i.imgur.com/esXH1MA.jpeg', alt: 'Child putting away a swimming towel after plans change' },
    { before: 4, url: 'https://i.imgur.com/vCXNGG5.jpeg', alt: 'Illustration of a family swimming together outdoors' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/AQoQCLr.jpeg', alt: 'Family occupied with separate tasks after getting home from shopping' },
    { before: 4, url: 'https://i.imgur.com/QtZIHHW.jpeg', alt: 'Illustration of a family talking over a shared meal' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/sb6R4ov.jpeg', alt: 'Child waiting to share a comic while a parent is busy' },
    { before: 5, url: 'https://i.imgur.com/POx8URq.jpeg', alt: 'Illustration of a parent and child reading together in a green space' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/6ZLtAcb.jpeg', alt: 'Mother hesitating over dance steps at home' },
    { before: 5, url: 'https://i.imgur.com/d9VoHUz.jpeg', alt: 'Illustration of a mother and daughter joining a group fitness activity' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/sUm3onv.jpeg', alt: 'Mother and daughter working out how to get around together' },
    { before: 5, url: 'https://i.imgur.com/JtQSNkC.jpeg', alt: 'Illustration of a mother and daughter exploring by community transport' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/FNcmu1e.jpeg', alt: 'Parent watching a neighborhood basketball game among other spectators' },
    { before: 5, url: 'https://i.imgur.com/Rin3f6Q.jpeg', alt: 'Illustration of neighbors getting to know each other at a basketball game' }
  ],
  [
    { before: 4, url: 'https://i.imgur.com/iU1ShBx.jpeg', alt: 'Relatives looking for seats at a crowded family gathering' },
    { before: 5, url: 'https://i.imgur.com/9ieAJbT.jpeg', alt: 'Illustration of relatives catching up in a spacious function hall' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/CnbkGmu.jpeg', alt: 'Mother pausing with a book while her family continues walking' },
    { before: 5, url: 'https://i.imgur.com/A265cCZ.jpeg', alt: 'Illustration of family members walking and resting at their own pace in a green space' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/ZFAo5qH.jpeg', alt: 'Family members preparing to go their separate ways after Mass' },
    { before: 5, url: 'https://i.imgur.com/HCl0bDf.jpeg', alt: 'Illustration of a family lingering together over coffee after Mass' }
  ],
  [
    { before: 3, url: 'https://i.imgur.com/tuMinGL.jpeg', alt: 'Couple comparing transport and recreation priorities at home' },
    { before: 5, url: 'https://i.imgur.com/bjy3wEA.jpeg', alt: 'Illustration of a family exploring outdoor spaces during a community visit' }
  ]
];

function na_buildBuyerFollowupHtml_(project, greeting, body, number) {
  var theme = {
    'Savia Parkway': {
      logo: NE_SAVIA_LOGO_URL, logoHeight: 110, header: '#2D5733', headerText: '#FFFFFF',
      background: '#F4F6F3', card: '#FFFFFF', text: '#2F5A35', border: '#D5E0D3',
      subtitle: 'BY 650 HOMES · TANZA, CAVITE', footer: 'Natanggap mo ang email na ito dahil nagpadala ka ng inquiry sa Savia Parkway website.',
      footerImage: NE_SAVIA_FOOTER_URL
    },
    'Alara Village': {
      logo: 'https://i.imgur.com/aLLztx4.png', logoHeight: 112, header: '#22372B', headerText: '#F5F1E8',
      background: '#E7EBDF', card: '#FFFDF7', text: '#26372B', border: '#D9DECF',
      subtitle: 'The Warmth of a True Filipino Home', footer: 'Natanggap mo ito kaugnay ng inquiry mo tungkol sa Alara Village.',
      site: NE_ALARA_SITE_URL, linkText: 'Explore Alara Village'
    },
    'Viati Homes': {
      logo: 'https://i.imgur.com/KmEE9e2.png', logoHeight: 192,
      header: '#234D3B', headerText: '#FFFFFF',
      background: '#EEF3E9', card: '#FFFFFF', text: '#25382D', border: '#D7E1D4',
      subtitle: 'Community Garden Village · Naic, Cavite',
      footer: 'Natanggap ninyo ang email na ito kaugnay ng inquiry ninyo tungkol sa Viati Homes Naic.',
      site: 'https://adhikaproperties.wixsite.com/viati-homes-naic', linkText: 'Explore Viati Homes Naic'
    },
    'Lancaster New City': {
      logo: 'https://i.imgur.com/sSsElhQ.png', logoHeight: 84, header: '#FFFFFF', headerText: '#21473B',
      background: '#EEF4EF', card: '#FFFFFF', text: '#243B33', border: '#D8E3D9',
      subtitle: 'Live, Learn, Work, Play and Pray', footer: 'Lancaster New City · Cavite',
      site: 'https://www.lancasternewcity.com.ph/', linkText: 'Explore Lancaster New City'
    }
  }[project];
  if (!theme) throw new Error('Missing buyer follow-up email theme: ' + project);

  // Story images only appear in HTML. Plain-text bodies retain the original copy.
  var storyImages = [
    {
      project: 'Alara Village',
      before: '🛏️ Puwedeng doon magsimula ang pagtingin sa Zila at Yana',
      number: 1,
      url: 'https://i.imgur.com/r2IDaD5.jpeg',
      alt: 'Filipino teenager preparing a sofa for the night while grandmother visits'
    },
    {
      project: 'Alara Village',
      before: '🌳 Kung tinitingnan pa ninyo ang Alara Village',
      number: 2,
      url: 'https://i.imgur.com/gsucpZQ.jpeg',
      alt: 'Filipino mother watching her child ride a bicycle in a neighborhood park'
    },
    {
      project: 'Lancaster New City',
      before: '📐 Kung townhouse pa rin ang tinitingnan ninyo sa Lancaster New City',
      number: 1,
      url: 'https://i.imgur.com/2SCvkoI.jpeg',
      alt: 'Filipino parent working from home while children enjoy family activities nearby'
    },
    {
      project: 'Savia Parkway',
      before: '📐 Puwedeng iyon ang gawing basehan',
      number: 1,
      url: 'https://i.imgur.com/kgBm3Iq.jpeg',
      alt: 'Filipino child arranging a study chair to open a wardrobe in a small bedroom'
    },
    {
      project: 'Savia Parkway',
      before: '🚗 Para sulit ang oras ninyo',
      number: 2,
      url: 'https://i.imgur.com/uLR5llr.jpeg',
      alt: 'Filipino family planning a Saturday house viewing together at the dining table'
    },
    {
      project: 'Lancaster New City',
      before: '📍 Kung binabalikan ninyo ang inquiry',
      number: 2,
      url: 'https://i.imgur.com/nRBy9nr.jpeg',
      alt: 'Filipino working parent checking grocery errands after arriving at a transport stop'
    }
  ];

  var saviaImages;
  if (project === 'Savia Parkway') {
    var saviaIndex = ne_getActiveBuyerFollowupTemplates_(project).findIndex(function (template) {
      return (number == null || template.number === number) && template.body === body;
    });
    saviaImages = NE_SAVIA_BUYER_FOLLOWUP_IMAGES_[saviaIndex];
  }

  var alaraImages;
  if (project === 'Alara Village') {
    var alaraIndex = ne_getActiveBuyerFollowupTemplates_(project).findIndex(function (template) {
      return (number == null || template.number === number) && template.body === body;
    });
    alaraImages = NE_ALARA_BUYER_FOLLOWUP_IMAGES_[alaraIndex];
  }

  var lancasterImages;
  if (project === 'Lancaster New City') {
    var lancasterIndex = ne_getActiveBuyerFollowupTemplates_(project).findIndex(function (template) {
      return (number == null || template.number === number) && template.body === body;
    });
    lancasterImages = NE_LANCASTER_BUYER_FOLLOWUP_IMAGES_[lancasterIndex];
  }

  var paragraphs = body.split('\n\n').map(function (paragraph, index) {
    var storyImage = lancasterImages ? lancasterImages.find(function (image) {
      return image.before === index;
    }) : alaraImages ? alaraImages.find(function (image) {
      return image.before === index;
    }) : saviaImages ? saviaImages.find(function (image) {
      return image.before === index;
    }) : storyImages.find(function (image) {
      return image.project === project && (number == null
        ? paragraph.indexOf(image.before) === 0
        : image.number === number && index === 3);
    });
    var imageHtml = storyImage
      ? '<div style="text-align:center;margin:20px 0 24px;"><img src="' + ne_escapeHtml_(storyImage.url) +
        '" alt="' + ne_escapeHtml_(storyImage.alt) + '" width="560" style="display:block;width:100%;max-width:560px;height:auto;margin:0 auto;border:0;border-radius:10px;"></div>'
      : '';
    var content = ne_escapeHtml_(paragraph).replace(/\r?\n/g, '<br>');
    return index === 0
      ? '<h1 style="margin:0 0 18px;font-size:22px;line-height:1.35;">' + content + '</h1>'
      : imageHtml + '<p style="margin:0 0 14px;">' + content + '</p>';
  }).join('');
  var footerImage = theme.footerImage
    ? '<tr><td><img src="' + ne_escapeHtml_(theme.footerImage) + '" alt="Savia Parkway team" style="display:block;width:100%;height:auto;border:0;"></td></tr>'
    : '';
  var signed = na_buyerFollowupSignoff_(project).split('\n');
  var signoff = '<strong>' + ne_escapeHtml_(signed[0]) + '</strong>' +
    (signed[1] ? '<br><span style="font-size:13px;">' + ne_escapeHtml_(signed[1]) + '</span>' : '');
  var facebook = project === 'Savia Parkway' && NE_SAVIA_FB_URL
    ? '<tr><td align="center" style="padding:16px 24px;"><a href="' + ne_escapeHtml_(NE_SAVIA_FB_URL) +
      '" style="display:inline-block;background:#1877F2;color:#FFFFFF;font-size:12px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:4px;">&#128077; Join us on Facebook</a></td></tr>'
    : '';
  var siteLink = theme.site
    ? '<br><a href="' + ne_escapeHtml_(theme.site) + '" style="color:' + theme.text + ';">' + ne_escapeHtml_(theme.linkText) + '</a>'
    : '';

  return ne_encodeNonAsciiHtml_(
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>' +
    '<body style="margin:0;font-family:Arial,Helvetica,sans-serif;background:' + theme.background + ';color:' + theme.text + ';">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 10px;">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:' + theme.card + ';border:1px solid ' + theme.border + ';">' +
    (project === 'Savia Parkway'
      ? '<tr><td align="center" bgcolor="#2D5733" style="background:#2D5733;padding:34px 24px 22px;">' +
        '<img src="' + ne_escapeHtml_(theme.logo) + '" alt="Savia Parkway" style="display:block;width:auto;height:110px;max-width:100%;margin:0 auto 14px;border:0;">' +
        '<div style="font-size:10px;letter-spacing:1.5px;font-weight:700;color:#9DB89A;">BY 650 HOMES &nbsp;&middot;&nbsp; TANZA, CAVITE</div></td></tr>'
      : project === 'Alara Village'
      ? '<tr><td align="center" bgcolor="#22372B" style="padding:8px 16px 20px;color:#f5f1e8;text-align:center;">' +
        '<img src="' + ne_escapeHtml_(theme.logo) + '" width="112" alt="Alara Village logo" style="display:block;width:112px;max-width:100%;height:auto;margin:0 auto;border:0;">' +
        '<div style="font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.2;font-weight:700;">ALARA VILLAGE</div>' +
        '<div style="padding-top:3px;font-size:26px;line-height:1.25;font-family:\'Brush Script MT\',\'Segoe Script\',\'URW Chancery L\',cursive;font-style:italic;">The Warmth of a True Filipino Home</div></td></tr>'
      : '<tr><td align="center" bgcolor="' + theme.header + '" style="padding:24px 16px;color:' + theme.headerText + ';border-bottom:1px solid ' + theme.border + ';">' +
    (theme.logo ? '<img src="' + ne_escapeHtml_(theme.logo) + '" height="' + theme.logoHeight + '" alt="' + ne_escapeHtml_(project) + ' logo" style="display:block;height:' + theme.logoHeight + 'px;width:auto;max-width:100%;margin:0 auto ' + (project === 'Viati Homes' ? '-48px' : '10px') + ';border:0;">' : '') +
    (project === 'Savia Parkway' ? '' : '<strong style="font-size:18px;">' + ne_escapeHtml_(project) + '</strong><br>') +
    '<span style="font-size:13px;">' + ne_escapeHtml_(theme.subtitle) + '</span></td></tr>') +
    '<tr><td style="padding:26px 30px;font-size:15px;line-height:1.7;"><p style="margin:0 0 16px;"><strong>' + ne_escapeHtml_(greeting) + '</strong></p>' +
    paragraphs + '<div style="border-top:1px solid ' + theme.border + ';padding-top:16px;">' + signoff + '</div></td></tr>' +
    footerImage + facebook + '<tr><td align="center" style="padding:14px 20px;font-size:12px;line-height:1.6;background:' + theme.background + ';">' +
    ne_escapeHtml_(theme.footer) + (project === 'Savia Parkway' ? '<br>Kung hindi ikaw ang nagpadala nito, maaari mong balewalain ang mensaheng ito.' : '') + siteLink + '<p style="margin:8px 0 0;">Kung ayaw na ninyong makatanggap ng follow-up, mag-reply lang ng STOP.</p>' +
    '</td></tr></table></td></tr></table></body></html>'
  );
}

function na_testSaviaFollowup1() {
  return na_sendBuyerFollowupTest_('Savia Parkway', 1);
}

function na_testSaviaFollowup2() {
  return na_sendBuyerFollowupTest_('Savia Parkway', 2);
}

function na_testAlaraFollowup1() {
  return na_sendBuyerFollowupTest_('Alara Village', 1);
}

function na_testAlaraFollowup2() {
  return na_sendBuyerFollowupTest_('Alara Village', 2);
}

function na_testLancasterFollowup1() {
  return na_sendBuyerFollowupTest_('Lancaster New City', 1);
}

function na_testLancasterFollowup2() {
  return na_sendBuyerFollowupTest_('Lancaster New City', 2);
}

function na_testViatiFollowup1() {
  return na_sendBuyerFollowupTest_('Viati Homes', 1);
}

function na_testViatiFollowup2() {
  return na_sendBuyerFollowupTest_('Viati Homes', 2);
}

// Set TEST_PROJECT and TEST_STEP (1–10) in NA_BUYER_SETUP_ in NurtureAutomation.js.
// Existing NA_BUYER_FOLLOWUP_TEST_* Script Properties take precedence.
function na_testBuyerFollowup() {
  na_requireBuyerFollowupAdmin_();
  var props = PropertiesService.getScriptProperties();
  var project = na_clean_(props.getProperty('NA_BUYER_FOLLOWUP_TEST_PROJECT') || NA_BUYER_SETUP_.TEST_PROJECT);
  var step = Number(props.getProperty('NA_BUYER_FOLLOWUP_TEST_STEP') || NA_BUYER_SETUP_.TEST_STEP);
  if (!Object.prototype.hasOwnProperty.call(NE_HOT_AMENITY_FOLLOWUPS_, project) ||
      !Number.isInteger(step) || step < 1 || step > 10) {
    throw new Error('Set an exact buyer follow-up project and a test step from 1 to 10.');
  }
  return na_sendBuyerFollowupTest_(project, step);
}

function na_sendBuyerFollowupTest_(project, number) {
  var recipient = String(NE_TEST_EMAIL || '').trim();
  if (recipient.toLowerCase() !== 'arevalo.innersparc@gmail.com') {
    throw new Error('NE_TEST_EMAIL must be arevalo.innersparc@gmail.com for buyer follow-up tests.');
  }

  var label = project + ' - Follow-up ' + number;
  var template = ne_getActiveBuyerFollowupTemplates_(project)[number - 1];
  if (!template || !template.subject || !template.body) {
    throw new Error('Buyer follow-up template is missing or incomplete: ' + label);
  }
  if (MailApp.getRemainingDailyQuota() < 1) {
    throw new Error('No Gmail recipient quota remains for ' + label + '.');
  }

  var body = 'Hi Test Buyer,\n\n' + template.body +
    '\n\n' + na_buyerFollowupSignoff_(project) + '\n\nKung ayaw na ninyong makatanggap ng follow-up, mag-reply lang ng STOP.';
  try {
    ne_sendUtf8Email_(recipient, '[TEST - ' + label + '] ' + template.subject, body,
      cm_mailOpts_({ htmlBody: na_buildBuyerFollowupHtml_(project, 'Hi Test Buyer,', template.body, template.number) }));
  } catch (error) {
    throw new Error('Buyer follow-up test failed or was unconfirmed for ' + label +
      '. No automatic retry. ' + error.message);
  }

  var summary = 'Successfully sent ' + label + ' to ' + recipient;
  Logger.log(summary);
  return summary;
}

