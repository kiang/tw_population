// The July 2015 age file has no village IDs. Match the area and village
// from the profile CSV, accounting for spelling and split registry offices.
function villageKey(area, village) {
    return area.replace(/臺/g, '台').replace(/\s/g, '')
        .replace(/^高雄市(三民|鳳山)[一二]$/, '高雄市$1區') + '/' + village;
}

function indexAgeData(csv) {
    var rows = new Map();
    // This snapshot has unquoted fields. Keep each line intact until selected.
    csv.trim().split(/\r?\n/).forEach(function (line) {
        var fields = line.split(',', 3);
        if (fields[0] === '10407') {
            rows.set(villageKey(fields[1], fields[2]), line);
        }
    });
    return rows;
}

function ageGroups(line, profile) {
    if (!line || profile[0] !== '2015-07') {
        return null;
    }
    // Seven profile columns, then male/female pairs for ages 0..99 and 100+.
    var counts = line.split(',').slice(7);
    if (counts.length !== 202 || !counts.every(function (n) { return /^\d+$/.test(n); })) {
        return null;
    }
    var groups = [];
    var men = 0, women = 0;
    for (var age = 0; age <= 100; age += 5) {
        var group = {label: age === 100 ? '100+' : age + '–' + (age + 4), male: 0, female: 0};
        for (var year = age; year < age + 5 && year <= 100; year++) {
            group.male += Number(counts[year * 2]);
            group.female += Number(counts[year * 2 + 1]);
        }
        men += group.male;
        women += group.female;
        groups.push(group);
    }
    if (men !== Number(profile[6]) || women !== Number(profile[7]) || men + women !== Number(profile[5])) {
        return null;
    }
    return groups.reverse();
}

function drawPyramid(container, title, groups) {
    var peak = 1;
    groups.forEach(function (group) {
        peak = Math.max(peak, group.male, group.female);
    });
    function bar(count) {
        return '<span class="pyramid-bar" style="width:' + (count / peak * 100) + '%"></span>';
    }

    var table = document.createElement('table');
    var caption = table.createCaption();
    caption.textContent = title + '人口金字塔';
    var month = document.createElement('small');
    month.textContent = '2015 年 7 月';
    caption.appendChild(month);
    table.createTHead().innerHTML = '<tr><th scope="col">男性（人）</th>' +
        '<th scope="col">年齡（歲）</th><th scope="col">女性（人）</th></tr>';
    var body = table.createTBody();
    groups.forEach(function (group) {
        body.insertRow().innerHTML = '<td><div>' + group.male + bar(group.male) + '</div></td>' +
            '<th scope="row">' + group.label + '</th>' +
            '<td><div>' + bar(group.female) + group.female + '</div></td>';
    });
    container.replaceChildren(table);
}

var showPopulationPyramid = (function () {
    var data;
    var selected;
    return async function (profile, title) {
        var container = document.getElementById('populationPyramid');
        selected = profile;
        if (!profile) {
            container.textContent = '此村里沒有分齡資料。';
            return;
        }
        container.textContent = '正在載入人口金字塔…';
        // Only fetch once, on the first selection. The map lives on gh-pages,
        // while the matching single-year counts live on master.
        if (!data) {
            data = fetch('https://raw.githubusercontent.com/kiang/tw_population/master/docs/population/2015/07/data10407M030.csv')
                .then(function (response) {
                    if (!response.ok) {
                        throw new Error(response.statusText);
                    }
                    return response.text();
                }).then(indexAgeData);
        }
        var rows;
        try {
            rows = await data;
        } catch (error) {
            data = null;
            if (profile === selected) {
                container.textContent = '分齡資料載入失敗，請重新點選村里再試。';
            }
            return;
        }
        if (profile !== selected) {
            return;
        }
        var groups = ageGroups(rows.get(villageKey(profile[2], profile[3])), profile);
        if (groups) {
            drawPyramid(container, title, groups);
        } else {
            container.textContent = '此村里沒有相符的分齡資料。';
        }
    };
}());
