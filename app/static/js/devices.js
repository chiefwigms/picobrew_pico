function showAlert(msg, type) {
    $('#alert').html("<div class='w-100 alert text-center alert-" + type + "'>" + msg + "</div>");
    $('#alert').show();
}

function save_device(uid){
    var fd = new FormData();
    fd.append('alias', $('#alias_' + uid).val());
    fd.append('ip_addr', $('#ip_addr_' + uid).val() || '');
    fd.append('alt_firmware', $('#alt_firmware_' + uid).is(':checked') ? 'on' : '');

    $.ajax({
        url: '/devices/' + uid,
        type: 'POST',
        data: fd,
        processData: false,
        contentType: false,
        success: function(data) {
            showAlert("Success!", "success");
            setTimeout(function () { window.location.href = '/devices';}, 2000);
        },
        error: function(request, status, error) {
            showAlert("Error: " + request.responseText, "danger");
        },
    });
};

function delete_device(machine_type, uid){
    if (confirm("Are you sure?")){
        var fd = new FormData();
        fd.append( 'machine_type', machine_type );

		$.ajax({
			url: '/devices/' + uid,
			type: 'DELETE',
            data: fd,
            processData: false,
            contentType: false,
            success: function(data) {
                showAlert("Success!", "success");
                setTimeout(function () { window.location.href = '/devices';}, 2000);
            },
            error: function(request, status, error) {
                showAlert("Error: " + request.responseText, "danger");
            },
		});
    }
};
