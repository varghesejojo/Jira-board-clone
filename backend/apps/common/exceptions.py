from rest_framework.views import exception_handler
from rest_framework.response import Response
from rest_framework import status

def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)

    if response is not None:
        msg = getattr(exc, 'detail', 'An error occurred while processing the request.')
        if isinstance(msg, dict) and msg:
            first_key, first_val = next(iter(msg.items()))
            if isinstance(first_val, list) and first_val:
                msg = f"{first_key.replace('_', ' ').capitalize()}: {first_val[0]}"
            elif isinstance(first_val, str):
                msg = f"{first_key.replace('_', ' ').capitalize()}: {first_val}"
            else:
                msg = 'Validation failed.'
        elif isinstance(msg, list) and msg:
            msg = str(msg[0])
        elif isinstance(msg, (dict, list)):
            msg = 'Validation failed.'

        customized_response = {
            'success': False,
            'status_code': response.status_code,
            'errors': response.data,
            'message': msg
        }
        response.data = customized_response
    else:
        # Handle unhandled server errors gracefully
        customized_response = {
            'success': False,
            'status_code': status.HTTP_500_INTERNAL_SERVER_ERROR,
            'errors': str(exc),
            'message': 'Internal server error occurred.'
        }
        response = Response(customized_response, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    return response
